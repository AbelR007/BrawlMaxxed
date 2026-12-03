import { ACTIVE_BRAWLERS, ALL_BRAWLERS, BRAWLER_BY_ID } from '../data/brawlers';
import { MAP_BY_ID, RANKED_MAPS } from '../data/maps';
import {
  BanSuggestion,
  Brawler,
  DraftState,
  MatchPlaybook,
  NemesisStat,
  PersonalBrawlerStats,
  PickOrder,
  RankedMap,
  Recommendation,
} from '../types';
import { getMapMasteryBonus } from './matchHistoryEngine';

interface ScoredCandidate {
  brawler: Brawler;
  score: number;
  isPrime: boolean;
  isMetaPick: boolean;
  mapFitReason: string;
  synergyReason: string;
  counterReason: string;
  badges: string[];
}

function getPickedIds(draft: DraftState): Set<string> {
  const set = new Set<string>(draft.bans);
  if (draft.myPick) set.add(draft.myPick);
  draft.allies.forEach((id) => id && set.add(id));
  draft.enemies.forEach((id) => id && set.add(id));
  return set;
}

function scoreCandidate(
  b: Brawler,
  map: RankedMap,
  pickOrder: PickOrder,
  allies: Brawler[],
  enemies: Brawler[],
  primeSet: Set<string>,
  personalStats?: Record<string, PersonalBrawlerStats>
): ScoredCandidate {
  const isPrime = primeSet.has(b.id);
  const isMetaPick = map.metaPicks.includes(b.id);

  // 1. Base Nov 2026 Meta + Mode Affinity (map-first weighting so map specialists surface)
  let score = b.metaScore * 0.45 + b.modeAffinity[map.mode] * 0.55;
  const badges: string[] = [];

  // Personal BrawlMaxxed Mastery & Map History Boost (honest W-L + KDA)
  const pStat = personalStats?.[b.id];
  if (pStat && pStat.games > 0) {
    const mapBonus = getMapMasteryBonus(personalStats, b.id, map.id);
    score += pStat.masteryDelta + mapBonus;
    const losses = pStat.games - pStat.wins;
    const recordText =
      pStat.games === 1
        ? `${pStat.wins}W-${losses}L`
        : `${pStat.wins}W-${losses}L (${pStat.winRate}%)`;
    const kdaText = pStat.avgKda !== null ? ` • ${pStat.avgKda} KDA` : '';
    const mvpText = pStat.mvps > 0 ? ` • ${pStat.mvps} MVP` : '';
    badges.push(`${recordText}${mvpText}${kdaText}`);
  }

  if (isMetaPick) {
    score += 24;
    badges.push('Map S-Tier');
  }
  if (map.topClasses.includes(b.brawlerClass)) {
    score += 6;
  }
  if (b.nerfed) {
    score -= 10;
  }

  // Map geometry fit
  if (map.openness === 'open') {
    if (b.tags.includes('sniper') || b.tags.includes('poke')) score += 8;
    if (b.tags.includes('aggro-tank') && !b.tags.includes('dive')) score -= 9;
    if (b.tags.includes('thrower')) score -= 6;
  } else if (map.openness === 'walled') {
    if (b.tags.includes('thrower') || b.tags.includes('choke-control')) score += 8;
    if (b.tags.includes('sniper') && !b.tags.includes('wall-break')) score -= 7;
  }
  if (map.wallBreakValue === 'high' && b.tags.includes('wall-break')) {
    score += 7;
  }
  if (map.bushDensity === 'high' && b.tags.includes('bush-scout')) {
    score += 6;
  }

  // 2. Pick Order & High-Agency Playmaker Weight
  const isLatePick = pickOrder === '4th/5th' || pickOrder === '6th';
  const counterMultiplier = pickOrder === '6th' ? 1.45 : pickOrder === '4th/5th' ? 1.25 : 1.0;

  if (pickOrder === '1st') {
    if (b.playmaker) score += 8;
    // Penalize easily hard-countered blind picks
    if (b.brawlerClass === 'Tank' && !['draco', 'hank', 'buster', 'ollie'].includes(b.id)) {
      score -= 10;
    }
    if (b.tags.includes('thrower') && !['juju', 'larry-lawrie'].includes(b.id)) {
      score -= 8;
    }
    if (['edgar', 'mortis', 'bull', 'el-primo'].includes(b.id)) {
      score -= 14;
    }
  }

  // Favor high-agency playmakers when anti-dive + backline pressure is needed
  const enemyHasBackline = enemies.some(
    (e) => e.brawlerClass === 'Marksman' || e.brawlerClass === 'Artillery' || e.brawlerClass === 'Support'
  );
  const enemyHasDive = enemies.some((e) => e.tags.includes('dive') || e.brawlerClass === 'Assassin');
  if (b.playmaker && (enemyHasBackline || enemyHasDive || pickOrder === '1st' || isLatePick)) {
    score += 7;
    if (b.tags.includes('anti-dive') || b.tags.includes('dive')) {
      badges.push('High-Agency');
    }
  }

  // 3. Ally Synergy
  let synergyDelta = 0;
  const synergyNotes: string[] = [];

  for (const ally of allies) {
    if (ally.brawlerClass === 'Artillery' && b.brawlerClass === 'Artillery') {
      synergyDelta -= 18;
      synergyNotes.push('Avoids double thrower');
    }
    if (
      ally.brawlerClass === 'Marksman' &&
      b.brawlerClass === 'Marksman' &&
      (map.mode === 'Brawl Ball' || map.mode === 'Hot Zone')
    ) {
      synergyDelta -= 12;
    }
    if (ally.brawlerClass === 'Tank' && b.brawlerClass === 'Tank' && map.openness !== 'walled') {
      synergyDelta -= 10;
    }
    // Complementary pairings
    if (ally.tags.includes('sniper') && b.tags.includes('anti-dive')) {
      synergyDelta += 9;
      synergyNotes.push(`Peels dive for ${ally.name}`);
    }
    if (ally.tags.includes('thrower') && b.tags.includes('anti-dive')) {
      synergyDelta += 8;
      synergyNotes.push(`Protects ${ally.name} from assassins`);
    }
    if (ally.tags.includes('aggro-tank') && b.tags.includes('healer-support')) {
      synergyDelta += 9;
      synergyNotes.push(`Sustains ${ally.name}`);
    }
    if (ally.tags.includes('wall-break') && b.tags.includes('sniper')) {
      synergyDelta += 8;
      synergyNotes.push(`Capitalizes on ${ally.name}'s wall-break`);
    }
    if (ally.tags.includes('choke-control') && b.tags.includes('playmaker')) {
      synergyDelta += 6;
      synergyNotes.push(`Follows up ${ally.name}'s zone control`);
    }
    // Warn if wall-breaker ruins ally thrower
    if (ally.tags.includes('thrower') && b.tags.includes('wall-break') && map.openness === 'walled') {
      synergyDelta -= 7;
    }
  }
  score += synergyDelta;

  // 4. Enemy Counter Matrix
  let counterDelta = 0;
  const counteredNames: string[] = [];
  const weakNames: string[] = [];

  for (const enemy of enemies) {
    if (b.countersBrawlers?.includes(enemy.id)) {
      counterDelta += 16 * counterMultiplier;
      counteredNames.push(enemy.name);
    } else if (b.countersClasses.includes(enemy.brawlerClass)) {
      counterDelta += 7 * counterMultiplier;
      counteredNames.push(enemy.name);
    }

    if (b.weakToBrawlers?.includes(enemy.id) || enemy.countersBrawlers?.includes(b.id)) {
      counterDelta -= 14 * counterMultiplier;
      weakNames.push(enemy.name);
    }

    // Tag-level counters
    if (enemy.tags.includes('aggro-tank') && b.tags.includes('anti-tank')) {
      counterDelta += 8 * counterMultiplier;
    }
    if (enemy.tags.includes('dive') && b.tags.includes('anti-dive')) {
      counterDelta += 8 * counterMultiplier;
    }
    if (enemy.tags.includes('thrower') && (b.tags.includes('dive') || b.tags.includes('wall-break'))) {
      counterDelta += 7 * counterMultiplier;
    }
    if (enemy.tags.includes('healer-support') && (b.id === 'crow' || b.id === 'byron' || b.tags.includes('anti-tank'))) {
      counterDelta += 7 * counterMultiplier;
    }
  }
  score += counterDelta;

  if (counteredNames.length >= 2) {
    badges.push('Hard Counter');
  }

  // Build concise 1-second scannable reasons
  const mapFitReason = isMetaPick
    ? `S-tier meta pick on ${map.name} (${map.mode}); ${b.metaNote ?? `${b.brawlerClass} excels here`}.`
    : `Strong ${map.mode} fit (${b.modeAffinity[map.mode]}% affinity) for ${map.openness} lanes.`;

  const synergyReason =
    synergyNotes.length > 0
      ? synergyNotes[0] + '.'
      : allies.length > 0
      ? `Balances ${allies.map((a) => a.name).join(' + ')} with ${b.brawlerClass} pressure.`
      : pickOrder === '1st'
      ? `Safe blind 1st pick—low counterability and high agency.`
      : `Flexible core anchor for ${map.name}.`;

  const uniqueCountered = Array.from(new Set(counteredNames));
  const counterReason =
    uniqueCountered.length > 0
      ? `Counters ${uniqueCountered.slice(0, 2).join(' & ')}${weakNames.length > 0 ? ` (watch ${weakNames[0]})` : ''}.`
      : enemies.length > 0
      ? `Holds even/favorable lane vs ${enemies.map((e) => e.name).join(', ')}.`
      : b.metaNote ?? `High Power 11 priority in Nov 2026 Ranked.`;

  return {
    brawler: b,
    score: Math.round(score * 10) / 10,
    isPrime,
    isMetaPick,
    mapFitReason,
    synergyReason,
    counterReason,
    badges,
  };
}

export function getDraftRecommendations(
  draft: DraftState,
  primeIds: string[],
  includeUpcoming = false,
  personalStats?: Record<string, PersonalBrawlerStats>,
  nemesisStats?: Record<string, NemesisStat>
): { recommendations: Recommendation[]; topBans: BanSuggestion[] } {
  const map = MAP_BY_ID[draft.mapId] ?? RANKED_MAPS[0];
  const primeSet = new Set(primeIds);
  const excluded = getPickedIds(draft);

  const allyIds = [draft.myPick, ...draft.allies].filter((id): id is string => Boolean(id));
  const allies = allyIds.map((id) => BRAWLER_BY_ID[id]).filter((b): b is Brawler => Boolean(b));
  const enemies = draft.enemies
    .map((id) => (id ? BRAWLER_BY_ID[id] : undefined))
    .filter((b): b is Brawler => Boolean(b));

  const pool = (includeUpcoming ? ALL_BRAWLERS : ACTIVE_BRAWLERS).filter((b) => !excluded.has(b.id));

  const scored = pool.map((b) =>
    scoreCandidate(b, map, draft.pickOrder, allies, enemies, primeSet, personalStats)
  );
  scored.sort((a, b) => b.score - a.score);

  // STRICT PRIORITY RULE: #1 MUST ALWAYS be from the user's active PRIME Team (if any PRIME brawler is available)
  // Return Top 10 recommendations (#1-#3 detailed, #4-#10 compact alternatives)
  const topPrime = scored.find((c) => c.isPrime);
  const recommendations: Recommendation[] = [];

  if (topPrime) {
    recommendations.push(toRecommendation(topPrime));
    const rest = scored.filter((c) => c.brawler.id !== topPrime.brawler.id).slice(0, 9);
    rest.forEach((c) => recommendations.push(toRecommendation(c)));
  } else {
    scored.slice(0, 10).forEach((c) => recommendations.push(toRecommendation(c)));
  }

  // Top 3 Bans (always computed so Best Banned Brawlers are visible at Step 3; protects Rec #1 on 1st Pick)
  const topBans: BanSuggestion[] = [];
  if (recommendations.length > 0) {
    const rec1 = recommendations[0].brawler;
    const banPool = ACTIVE_BRAWLERS.filter((b) => !excluded.has(b.id) && b.id !== rec1.id);

    const banScored = banPool.map((b) => {
      let threat = b.metaScore * 0.5 + b.modeAffinity[map.mode] * 0.3;
      let reason = `Top ${map.mode} meta threat on ${map.name}.`;

      if (draft.pickOrder === '1st' && (rec1.weakToBrawlers?.includes(b.id) || b.countersBrawlers?.includes(rec1.id))) {
        threat += 30;
        reason = `Directly counters your 1st-pick ${rec1.name} on ${map.name}.`;
      } else if (draft.pickOrder === '1st' && b.countersClasses.includes(rec1.brawlerClass)) {
        threat += 12;
        reason = `Pressures ${rec1.name} (${rec1.brawlerClass}) + strong on ${map.name}.`;
      }

      if (map.metaPicks.includes(b.id)) {
        threat += 15;
      }

      // Nemesis Detection: elevate ban priority if user repeatedly loses to this brawler
      const nem = nemesisStats?.[b.id];
      if (nem && nem.losses >= 2 && nem.lossRate >= 50) {
        const mapLossCount = nem.mapLosses[map.id] ?? 0;
        threat += 18 + mapLossCount * 8;
        reason = `Nemesis Alert (${nem.wins}W-${nem.losses}L vs ${b.name}) — priority ban.`;
      }

      return { brawler: b, threat, reason };
    });

    banScored.sort((a, b) => b.threat - a.threat);
    banScored.slice(0, 3).forEach((item) => {
      topBans.push({ brawler: item.brawler, reason: item.reason });
    });
  }

  return { recommendations, topBans };
}

function toRecommendation(c: ScoredCandidate): Recommendation {
  return {
    brawler: c.brawler,
    score: c.score,
    isPrime: c.isPrime,
    isMetaPick: c.isMetaPick,
    reasons: {
      mapFit: c.mapFitReason,
      synergy: c.synergyReason,
      counter: c.counterReason,
    },
    badges: c.badges,
  };
}

export function generateMatchPlaybook(
  targetBrawler: Brawler,
  draft: DraftState
): MatchPlaybook {
  const map = MAP_BY_ID[draft.mapId] ?? RANKED_MAPS[0];
  const allyIds = [draft.myPick, ...draft.allies].filter((id): id is string => Boolean(id));
  const allies = allyIds.map((id) => BRAWLER_BY_ID[id]).filter((b): b is Brawler => Boolean(b));
  const enemies = draft.enemies
    .map((id) => (id ? BRAWLER_BY_ID[id] : undefined))
    .filter((b): b is Brawler => Boolean(b));

  // Build team comp of up to 3 (target + allies)
  const teamComp: Brawler[] = [targetBrawler, ...allies.filter((a) => a.id !== targetBrawler.id)].slice(0, 3);

  // Adaptive Gears tailored to map & enemy comp
  const gears: [string, string] = [...targetBrawler.defaultBuild.gears];
  const gearReasons: string[] = [];

  if (map.bushDensity === 'high' && (targetBrawler.tags.includes('bush-scout') || targetBrawler.brawlerClass === 'Controller' || targetBrawler.brawlerClass === 'Marksman')) {
    gears[1] = 'Vision';
    gearReasons.push(`Vision gear counters ${map.name}'s heavy bushes`);
  } else if (enemies.some((e) => e.brawlerClass === 'Marksman' || e.brawlerClass === 'Assassin') && gears[1] !== 'Shield') {
    gears[1] = 'Shield';
    gearReasons.push('Shield gear absorbs enemy burst/sniper poke');
  } else if (enemies.some((e) => e.brawlerClass === 'Tank') && gears[0] !== 'Damage') {
    gears[0] = 'Damage';
    gearReasons.push('Damage gear maximizes tank shred');
  }

  const buildReasoning =
    targetBrawler.defaultBuild.note ??
    (gearReasons.length > 0
      ? gearReasons.join('; ') + '.'
      : `Optimal Power 11 loadout for ${map.mode} (${map.name}).`);

  // Lane assignments
  const hasThrower = teamComp.some((b) => b.tags.includes('thrower'));
  const hasWallBreak = teamComp.some((b) => b.tags.includes('wall-break'));

  const sortedForMid = [...teamComp].sort((a, b) => {
    const scoreMid = (x: Brawler) =>
      (x.brawlerClass === 'Controller' ? 3 : 0) +
      (x.brawlerClass === 'Marksman' ? 2 : 0) +
      (x.tags.includes('choke-control') ? 2 : 0) +
      (x.tags.includes('dive') ? -1 : 0);
    return scoreMid(b) - scoreMid(a);
  });

  const midBrawler = sortedForMid[0];
  const remaining = teamComp.filter((b) => b.id !== midBrawler?.id);
  const leftBrawler = remaining[0];
  const rightBrawler = remaining[1];

  let wallWarning = map.laneGuide.wallWarning;
  if (hasThrower && hasWallBreak) {
    wallWarning = `CAUTION: You have both a Thrower and Wall-Breaker—only break ENEMY cover, never your own thrower walls!`;
  } else if (hasThrower) {
    wallWarning = `DO NOT break mid/side defensive walls—your Thrower needs them for lane control.`;
  }

  // Win Condition tailored to comp
  let winCondition = map.winCondition;
  if (map.mode === 'Heist' && teamComp.some((b) => b.tags.includes('safe-melter'))) {
    winCondition = `Safe Race / Split Pressure: ${map.winCondition}`;
  } else if (teamComp.some((b) => b.tags.includes('dive')) && teamComp.some((b) => b.tags.includes('anti-dive'))) {
    winCondition = `Staggered Dive & Peel: ${map.winCondition}`;
  }

  const enemyRules =
    enemies.length > 0
      ? enemies.map((e) => ({
          enemyName: e.name,
          enemyClass: e.brawlerClass,
          rule: e.counterplayRule,
        }))
      : [
          {
            enemyName: 'Enemy Draft Open',
            enemyClass: 'Damage Dealer' as const,
            rule: 'Add enemy picks on the left board to unlock specific 1-line matchup rules.',
          },
        ];

  return {
    targetBrawler,
    teamComp,
    enemyComp: enemies,
    map,
    optimalBuild: {
      gadget: targetBrawler.defaultBuild.gadget,
      starPower: targetBrawler.defaultBuild.starPower,
      gears,
      buildReasoning,
    },
    lanes: {
      left: {
        brawler: leftBrawler ? leftBrawler.name : 'Flex Left Lane',
        role: map.laneGuide.left,
      },
      mid: {
        brawler: midBrawler ? midBrawler.name : targetBrawler.name,
        role: map.laneGuide.mid,
      },
      right: {
        brawler: rightBrawler ? rightBrawler.name : 'Flex Right Lane',
        role: map.laneGuide.right,
      },
      wallWarning,
    },
    winCondition,
    enemyRules,
  };
}
