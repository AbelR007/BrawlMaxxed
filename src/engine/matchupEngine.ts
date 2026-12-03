import { ACTIVE_BRAWLERS } from '../data/brawlers';
import { Brawler, CoreIdentity, MatchupResult, OlympicsMetrics, RankedMap, TacticalCategory } from '../types';

/**
 * 3-Category Macro RPS Triangle:
 * Anti-Tank > Aggressive > Control > Anti-Tank
 */
const CATEGORY_ADVANTAGE: Record<TacticalCategory, TacticalCategory> = {
  'Anti-Tank': 'Aggressive',
  Aggressive: 'Control',
  Control: 'Anti-Tank',
};

const clamp = (min: number, max: number, val: number) => Math.max(min, Math.min(max, Math.round(val)));

export function computeOlympicsMetrics(b: Brawler): OlympicsMetrics {
  const ci = b.coreIdentity;
  if (ci) {
    const mobilityScore =
      ci.mobility === 'jump' ? 92 : ci.mobility === 'dash' ? 80 : ci.mobility === 'speed' ? 52 : 18;
    const wallBreakScore =
      ci.wallBreak === 'main' ? 92 : ci.wallBreak === 'super' ? 78 : ci.wallBreak === 'gadget' ? 54 : 10;
    const ccBonus =
      ci.hardCC === 'stun' || ci.hardCC === 'silence'
        ? 20
        : ci.hardCC === 'pull' || ci.hardCC === 'knockback'
        ? 15
        : ci.hardCC === 'slow'
        ? 10
        : 0;

    return {
      duel1v1: clamp(
        10,
        99,
        ci.burstDamage * 11 + ci.sustainedDps * 6 + ci.hpTier * 5 + ci.selfSustain * 6 + ccBonus * 0.5
      ),
      zonePresence: clamp(
        10,
        99,
        ci.macroSpectrum.control * 0.34 + ci.rangeTier * 5 + (ci.petSpawner ? 14 : 0) + ccBonus * 0.6
      ),
      tankShred: clamp(
        10,
        99,
        ci.macroSpectrum.antiTank * 0.3 + ci.sustainedDps * 9 + (ci.percentHpDamage ? 24 : 0) + ci.burstDamage * 3
      ),
      heistDps: clamp(
        10,
        99,
        ci.safeMelt * 22 + ci.sustainedDps * 7 + ci.reloadTempo * 5 + (ci.petSpawner ? 8 : 0)
      ),
      mobilityEscape: clamp(
        10,
        99,
        mobilityScore * 0.68 + ci.antiDivePeel * 9 + ci.reloadTempo * 2
      ),
      wallUtility: clamp(
        10,
        99,
        Math.max(wallBreakScore, ci.throwOverWalls ? 84 : 10) + (ci.pierce ? 8 : 0)
      ),
      survivability: clamp(
        10,
        99,
        ci.hpTier * 13 + ci.selfSustain * 11 + ci.antiDivePeel * 6 + (ci.mobility !== 'none' ? 10 : 0)
      ),
    };
  }

  // Fallback estimation for brawlers without full CoreIdentity yet
  const isTank = b.brawlerClass === 'Tank';
  const isAssassin = b.brawlerClass === 'Assassin';
  const isMarksman = b.brawlerClass === 'Marksman';
  const isArtillery = b.brawlerClass === 'Artillery';
  const isController = b.brawlerClass === 'Controller';
  const isSupport = b.brawlerClass === 'Support';

  return {
    duel1v1: clamp(20, 95, b.metaScore * 0.65 + (isAssassin || b.tags.includes('anti-dive') ? 22 : 10)),
    zonePresence: clamp(20, 95, (isController || isArtillery ? 74 : 45) + (b.tags.includes('choke-control') ? 14 : 0)),
    tankShred: clamp(15, 95, b.tags.includes('anti-tank') ? 82 : b.tacticalCategory === 'Anti-Tank' ? 72 : 38),
    heistDps: clamp(15, 95, b.tags.includes('safe-melter') ? 88 : b.modeAffinity.Heist * 0.8),
    mobilityEscape: clamp(15, 95, isAssassin || b.tags.includes('dive') ? 82 : isSupport ? 52 : 38),
    wallUtility: clamp(10, 95, b.tags.includes('wall-break') ? 78 : isArtillery ? 84 : 20),
    survivability: clamp(15, 95, isTank ? 86 : b.tags.includes('healer-support') ? 68 : isMarksman ? 36 : 52),
  };
}

const isActualDiver = (m: CoreIdentity) =>
  !m.throwOverWalls &&
  m.playstyleRole !== 'Backline Sniper' &&
  m.playstyleRole !== 'Support / Enabler' &&
  (m.rangeTier <= 3 || m.playstyleRole === 'Dive Assassin' || m.playstyleRole === 'Tempo Playmaker');

function computeTraitKitMatchup(
  a: CoreIdentity,
  b: CoreIdentity,
  brawlerA: Brawler,
  brawlerB: Brawler,
  map?: RankedMap
): { kitScore: number; traitReasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  // 1. Continuous 0-200 Macro Spectrum RPS
  // Anti-Tank > Aggression > Control > Anti-Tank
  // Attenuate Aggression > Control when aggressor is an immobile short-range tank
  const aAggroMult = a.mobility === 'none' && a.rangeTier <= 2 && b.rangeTier >= 4 ? 0.3 : 1;
  const bAggroMult = b.mobility === 'none' && b.rangeTier <= 2 && a.rangeTier >= 4 ? 0.3 : 1;

  const antiTankVsAggro =
    ((a.macroSpectrum.antiTank - 90) * Math.max(0, b.macroSpectrum.aggression - 75)) / 520 -
    ((b.macroSpectrum.antiTank - 90) * Math.max(0, a.macroSpectrum.aggression - 75)) / 520;
  const aggroVsControl =
    (((a.macroSpectrum.aggression - 90) * Math.max(0, b.macroSpectrum.control - 75)) / 520) * aAggroMult -
    (((b.macroSpectrum.aggression - 90) * Math.max(0, a.macroSpectrum.control - 75)) / 520) * bAggroMult;
  const controlVsAntiTank =
    ((a.macroSpectrum.control - 90) * Math.max(0, b.macroSpectrum.antiTank - 75)) / 520 -
    ((b.macroSpectrum.control - 90) * Math.max(0, a.macroSpectrum.antiTank - 75)) / 520;

  const macroDelta = clamp(-20, 20, antiTankVsAggro + aggroVsControl + controlVsAntiTank);
  score += macroDelta;
  if (macroDelta >= 7) {
    reasons.push(`${a.playstyleRole} macro profile out-tempos ${b.playstyleRole}`);
  } else if (macroDelta <= -7) {
    reasons.push(`${b.playstyleRole} macro profile pressures ${a.playstyleRole}`);
  }

  // 2. Wall-Break & Dive vs Throwers (Artillery)
  const aIsThrower = a.throwOverWalls && brawlerA.brawlerClass === 'Artillery';
  const bIsThrower = b.throwOverWalls && brawlerB.brawlerClass === 'Artillery';

  if (a.wallBreak !== 'none' && bIsThrower) {
    const bonus = a.wallBreak === 'super' || a.wallBreak === 'main' ? 20 : 13;
    score += bonus;
    reasons.push(`Wall-break (${a.wallBreak}) removes ${brawlerB.name}'s cover`);
  }
  if (b.wallBreak !== 'none' && aIsThrower) {
    const pen = b.wallBreak === 'super' || b.wallBreak === 'main' ? 20 : 13;
    score -= pen;
    reasons.push(`${brawlerB.name}'s wall-break (${b.wallBreak}) exposes thrower angles`);
  }

  if (isActualDiver(a) && (a.mobility === 'dash' || a.mobility === 'jump') && bIsThrower) {
    score += 15;
    reasons.push(`${a.mobility} mobility closes the gap onto throwers`);
  }
  if (isActualDiver(b) && (b.mobility === 'dash' || b.mobility === 'jump') && aIsThrower) {
    score -= 15;
    reasons.push(`Vulnerable to ${brawlerB.name}'s ${b.mobility} engage`);
  }

  // 3. Anti-Dive Peel & Hard CC vs Actual Divers
  if (a.antiDivePeel > 0 && isActualDiver(b) && (b.mobility === 'dash' || b.mobility === 'jump')) {
    const bonus = a.antiDivePeel * 7;
    score += bonus;
    reasons.push(`Anti-dive peel (${a.antiDivePeel}/3) shuts down ${b.mobility} engages`);
  }
  if (b.antiDivePeel > 0 && isActualDiver(a) && (a.mobility === 'dash' || a.mobility === 'jump')) {
    const pen = b.antiDivePeel * 7;
    score -= pen;
    reasons.push(`${brawlerB.name}'s anti-dive peel punishes ${a.mobility} commits`);
  }

  // 4. Tank Shred & % HP Damage vs High HP
  if (a.percentHpDamage && b.hpTier >= 4) {
    score += 20;
    reasons.push(`% HP damage melts ${brawlerB.name}'s high HP pool`);
  }
  if (b.percentHpDamage && a.hpTier >= 4) {
    score -= 20;
    reasons.push(`${brawlerB.name}'s % HP damage shreds tanks`);
  }

  if (a.sustainedDps >= 4 && b.hpTier >= 4 && a.macroSpectrum.antiTank >= 130) {
    score += 10;
    reasons.push(`High sustained DPS punishes frontline tanks`);
  }
  if (b.sustainedDps >= 4 && a.hpTier >= 4 && b.macroSpectrum.antiTank >= 130) {
    score -= 10;
    reasons.push(`Out-DPS'd in extended tank trades`);
  }

  // 5. Pierce vs Pet Spawners, and Spawners vs Slow-Reload Non-Pierce
  if (a.pierce && b.petSpawner) {
    score += 13;
    reasons.push(`Piercing attacks cleave through ${brawlerB.name}'s spawns`);
  }
  if (b.pierce && a.petSpawner) {
    score -= 13;
    reasons.push(`${brawlerB.name}'s pierce negates spawn body-blocking`);
  }
  if (a.petSpawner && !b.pierce && b.reloadTempo <= 2) {
    score += 14;
    reasons.push(`Spawns waste ${brawlerB.name}'s slow-reloading single-target ammo`);
  }
  if (b.petSpawner && !a.pierce && a.reloadTempo <= 2) {
    score -= 14;
    reasons.push(`${brawlerB.name}'s spawns drain your slow-reloading ammo`);
  }

  // 6. Anti-Heal vs Sustain / Team Heal
  if (a.antiHeal && (b.selfSustain >= 2 || b.teamHeal >= 2)) {
    score += 14;
    reasons.push(`Anti-heal cuts ${brawlerB.name}'s sustain/healing`);
  }
  if (b.antiHeal && (a.selfSustain >= 2 || a.teamHeal >= 2)) {
    score -= 14;
    reasons.push(`${brawlerB.name}'s anti-heal shuts down healing`);
  }

  // 7. Range Advantage (modulated by map openness & actual dive threats)
  const rangeDiff = a.rangeTier - b.rangeTier;
  const openMult = map?.openness === 'open' ? 1.35 : map?.openness === 'walled' ? 0.65 : 1.0;
  const bThreatensDive = isActualDiver(b) && (b.mobility === 'dash' || b.mobility === 'jump');
  const aThreatensDive = isActualDiver(a) && (a.mobility === 'dash' || a.mobility === 'jump');

  if (rangeDiff >= 2 && !bThreatensDive) {
    const perTier = b.mobility === 'none' ? 6.0 : 5.0;
    const bonus = Math.round(rangeDiff * perTier * openMult);
    score += bonus;
    reasons.push(`Range advantage (Tier ${a.rangeTier} vs ${b.rangeTier}) controls lane`);
  } else if (rangeDiff <= -2 && !aThreatensDive) {
    const perTier = a.mobility === 'none' ? 6.0 : 5.0;
    const pen = Math.round(Math.abs(rangeDiff) * perTier * openMult);
    score -= pen;
    reasons.push(`Out-ranged (Tier ${a.rangeTier} vs ${b.rangeTier}) in open space`);
  }

  // 8. Direct Hard-Counter / Weak-To Kit Overrides
  if (brawlerA.countersBrawlers?.includes(brawlerB.id) || brawlerB.weakToBrawlers?.includes(brawlerA.id)) {
    score += 20;
    reasons.push(`Signature kit hard-counter vs ${brawlerB.name}`);
  }
  if (brawlerA.weakToBrawlers?.includes(brawlerB.id) || brawlerB.countersBrawlers?.includes(brawlerA.id)) {
    score -= 20;
    reasons.push(`${brawlerB.name}'s kit directly counters you`);
  }

  return {
    kitScore: clamp(-95, 95, score),
    traitReasons: reasons,
  };
}

export function computeMatchup(a: Brawler, b: Brawler, map?: RankedMap): MatchupResult {
  const metaDelta =
    Math.round((a.metaScore - b.metaScore) * 0.35) +
    (map ? Math.round((a.modeAffinity[map.mode] - b.modeAffinity[map.mode]) * 0.2) : 0);

  if (a.coreIdentity && b.coreIdentity) {
    const { kitScore, traitReasons } = computeTraitKitMatchup(a.coreIdentity, b.coreIdentity, a, b, map);
    const clamped = clamp(-95, 95, kitScore + metaDelta);

    let verdict: MatchupResult['verdict'] = 'Even';
    if (clamped >= 35) verdict = 'Hard Counter';
    else if (clamped >= 12) verdict = 'Favorable';
    else if (clamped <= -35) verdict = 'Hard Threat';
    else if (clamped <= -12) verdict = 'Unfavorable';

    const summary =
      traitReasons[0] ??
      (kitScore >= 0
        ? `${a.coreIdentity.playstyleRole} holds slight mechanical edge.`
        : `Respect ${b.name}'s ${b.coreIdentity.playstyleRole} tools.`);

    return {
      opponent: b,
      score: clamped,
      kitScore,
      metaDelta,
      verdict,
      summary,
      traitReasons,
    };
  }

  // Legacy fallback for brawlers not yet upgraded to CoreIdentity
  let kitScore = 0;
  const reasons: string[] = [];

  // 1. 3-Category Macro Triangle
  if (CATEGORY_ADVANTAGE[a.tacticalCategory] === b.tacticalCategory) {
    kitScore += 18;
    reasons.push(`${a.tacticalCategory} naturally pressures ${b.tacticalCategory}`);
  } else if (CATEGORY_ADVANTAGE[b.tacticalCategory] === a.tacticalCategory) {
    kitScore -= 18;
    reasons.push(`${b.tacticalCategory} out-tempos ${a.tacticalCategory}`);
  }

  // 2. Class Counter Matrix
  const aCountersB = a.countersClasses.includes(b.brawlerClass);
  const bCountersA = b.countersClasses.includes(a.brawlerClass);
  if (aCountersB && !bCountersA) {
    kitScore += 14;
    reasons.push(`${a.brawlerClass} beats ${b.brawlerClass}`);
  } else if (bCountersA && !aCountersB) {
    kitScore -= 14;
    reasons.push(`Vulnerable to ${b.brawlerClass}`);
  }

  // 3. Direct Hard-Counter / Weak-To Overrides
  if (a.countersBrawlers?.includes(b.id) || b.weakToBrawlers?.includes(a.id)) {
    kitScore += 28;
    reasons.push(`Hard-counters ${b.name}'s kit`);
  }
  if (a.weakToBrawlers?.includes(b.id) || b.countersBrawlers?.includes(a.id)) {
    kitScore -= 28;
    reasons.push(`${b.name} directly counters your kit`);
  }

  // 4. Tag Interactions
  if (a.tags.includes('anti-tank') && b.tags.includes('aggro-tank')) kitScore += 12;
  if (b.tags.includes('anti-tank') && a.tags.includes('aggro-tank')) kitScore -= 12;

  if (a.tags.includes('anti-dive') && b.tags.includes('dive')) kitScore += 14;
  if (b.tags.includes('anti-dive') && a.tags.includes('dive')) kitScore -= 14;

  if ((a.tags.includes('dive') || a.tags.includes('wall-break')) && b.tags.includes('thrower')) {
    kitScore += 14;
  }
  if ((b.tags.includes('dive') || b.tags.includes('wall-break')) && a.tags.includes('thrower')) {
    kitScore -= 14;
  }

  if (a.tags.includes('sniper') && b.tags.includes('aggro-tank') && (!map || map.openness === 'open')) {
    kitScore += 10;
  }

  const clampedKit = clamp(-95, 95, kitScore);
  const clamped = clamp(-95, 95, clampedKit + metaDelta);

  let verdict: MatchupResult['verdict'] = 'Even';
  if (clamped >= 35) verdict = 'Hard Counter';
  else if (clamped >= 12) verdict = 'Favorable';
  else if (clamped <= -35) verdict = 'Hard Threat';
  else if (clamped <= -12) verdict = 'Unfavorable';

  const summary =
    reasons[0] ??
    (clamped >= 0
      ? `Favorable ${a.tacticalCategory} vs ${b.tacticalCategory} spacing.`
      : `Respect ${b.name}'s range/burst in lane.`);

  return {
    opponent: b,
    score: clamped,
    kitScore: clampedKit,
    metaDelta,
    verdict,
    summary,
    traitReasons: reasons,
  };
}

export function getAllMatchupsForBrawler(brawler: Brawler, map?: RankedMap): MatchupResult[] {
  return ACTIVE_BRAWLERS.filter((other) => other.id !== brawler.id)
    .map((other) => computeMatchup(brawler, other, map))
    .sort((x, y) => y.score - x.score);
}

export function getBestSynergyAllies(brawler: Brawler, map?: RankedMap): Brawler[] {
  const neededCategory: TacticalCategory =
    brawler.tacticalCategory === 'Control'
      ? 'Anti-Tank'
      : brawler.tacticalCategory === 'Anti-Tank'
      ? 'Aggressive'
      : 'Control';

  return ACTIVE_BRAWLERS.filter((other) => other.id !== brawler.id)
    .map((other) => {
      let syn = other.metaScore * 0.5;
      if (other.tacticalCategory === neededCategory) syn += 20;
      if (other.tacticalCategory !== brawler.tacticalCategory) syn += 10;
      if (brawler.tags.includes('thrower') && other.tags.includes('anti-dive')) syn += 16;
      if (brawler.tags.includes('sniper') && other.tags.includes('anti-dive')) syn += 14;
      if (brawler.tags.includes('aggro-tank') && other.tags.includes('healer-support')) syn += 15;
      if (map) syn += other.modeAffinity[map.mode] * 0.3;
      return { other, syn };
    })
    .sort((a, b) => b.syn - a.syn)
    .slice(0, 6)
    .map((x) => x.other);
}

export interface CompMetricPair {
  label: string;
  myScore: number;
  enemyScore: number;
}

export interface TargetThreatItem {
  enemy: Brawler;
  score: number;
  verdict: MatchupResult['verdict'];
  actionTip: string;
}

export interface TeamCompComparison {
  myWinPct: number;
  enemyWinPct: number;
  advantageDelta: number; // positive = my team favored
  verdict: string;
  metrics: CompMetricPair[];
  myAvgRating: number;
  enemyAvgRating: number;
  targets: TargetThreatItem[]; // enemies you hard counter / should target
  threats: TargetThreatItem[]; // enemies you should play safe against
}

function scoreTeamBase(team: Brawler[], map: RankedMap): { metaFit: number; synergy: number; agency: number } {
  if (team.length === 0) return { metaFit: 50, synergy: 50, agency: 50 };

  // 1. Meta & Map Fit (0-100)
  const metaFitAvg =
    team.reduce((acc, b) => {
      const mapBonus = map.metaPicks.includes(b.id) ? 10 : 0;
      const classBonus = map.topClasses.includes(b.brawlerClass) ? 4 : 0;
      return acc + Math.min(100, b.metaScore * 0.5 + b.modeAffinity[map.mode] * 0.5 + mapBonus + classBonus);
    }, 0) / team.length;

  // 2. 3-Category Synergy (0-100)
  const categories = new Set(team.map((b) => b.tacticalCategory));
  let synergy = 55 + (categories.size - 1) * 14; // +14 per distinct category
  const hasAntiDive = team.some((b) => b.tags.includes('anti-dive'));
  const hasBackline = team.some((b) => b.tags.includes('sniper') || b.tags.includes('thrower'));
  if (hasBackline && hasAntiDive) synergy += 10;
  if (team.filter((b) => b.brawlerClass === 'Artillery').length >= 2) synergy -= 18;
  if (team.filter((b) => b.brawlerClass === 'Tank').length >= 2 && map.openness === 'open') synergy -= 12;
  synergy = Math.max(25, Math.min(99, Math.round(synergy)));

  // 3. Draft Agency (0-100)
  const playmakers = team.filter((b) => b.playmaker).length;
  const ccCount = team.filter((b) => b.tags.includes('crowd-control') || b.tags.includes('anti-dive')).length;
  const wallBreakFit =
    map.wallBreakValue === 'high' && team.some((b) => b.tags.includes('wall-break')) ? 8 : 0;
  const agency = Math.max(30, Math.min(99, Math.round(58 + playmakers * 10 + ccCount * 6 + wallBreakFit)));

  return {
    metaFit: Math.round(metaFitAvg),
    synergy,
    agency,
  };
}

export function computeTeamCompComparison(
  myTeam: Brawler[],
  enemyTeam: Brawler[],
  map: RankedMap,
  focusBrawler?: Brawler | null
): TeamCompComparison {
  const myBase = scoreTeamBase(myTeam, map);
  const enemyBase = scoreTeamBase(enemyTeam, map);

  // Head-to-head matchup edge
  let totalEdge = 0;
  let pairs = 0;
  for (const mine of myTeam) {
    for (const enemy of enemyTeam) {
      totalEdge += computeMatchup(mine, enemy, map).score;
      pairs++;
    }
  }
  const avgEdge = pairs > 0 ? totalEdge / pairs : 0;
  const myMatchupScore = Math.max(15, Math.min(95, Math.round(50 + avgEdge * 0.75)));
  const enemyMatchupScore = Math.max(15, Math.min(95, Math.round(50 - avgEdge * 0.75)));

  const myAvgRating = Math.round((myBase.metaFit + myMatchupScore + myBase.synergy + myBase.agency) / 4);
  const enemyAvgRating = Math.round(
    (enemyBase.metaFit + enemyMatchupScore + enemyBase.synergy + enemyBase.agency) / 4
  );

  const delta = myAvgRating - enemyAvgRating;
  const myWinPct = Math.max(18, Math.min(82, Math.round(50 + delta * 1.15)));
  const enemyWinPct = 100 - myWinPct;

  let verdict = 'Even / Skill-Dependent Draft';
  if (delta >= 12) verdict = 'Strong Comp Advantage — Your draft out-scales & counters';
  else if (delta >= 5) verdict = 'Favorable Comp — Slight edge in map fit & matchups';
  else if (delta <= -12) verdict = 'Draft Deficit — Enemy has strong counter pressure; play disciplined';
  else if (delta <= -5) verdict = 'Slightly Unfavorable — Rely on lane swaps & counter-picks';

  // Target Priority (who focusBrawler / myTeam hard counters) & Play Safe Against (threats)
  const evaluator = focusBrawler ?? myTeam[0] ?? null;
  const targets: TargetThreatItem[] = [];
  const threats: TargetThreatItem[] = [];

  if (evaluator && enemyTeam.length > 0) {
    const results = enemyTeam.map((enemy) => {
      const m = computeMatchup(evaluator, enemy, map);
      return { enemy, m };
    });

    results
      .filter((r) => r.m.score >= 12)
      .sort((a, b) => b.m.score - a.m.score)
      .forEach((r) => {
        targets.push({
          enemy: r.enemy,
          score: r.m.score,
          verdict: r.m.verdict,
          actionTip: `Target ${r.enemy.name} in lane — ${r.m.summary}`,
        });
      });

    results
      .filter((r) => r.m.score <= -12)
      .sort((a, b) => a.m.score - b.m.score)
      .forEach((r) => {
        threats.push({
          enemy: r.enemy,
          score: r.m.score,
          verdict: r.m.verdict,
          actionTip: `Play safe vs ${r.enemy.name}: ${r.enemy.counterplayRule}`,
        });
      });
  }

  return {
    myWinPct,
    enemyWinPct,
    advantageDelta: delta,
    verdict,
    myAvgRating,
    enemyAvgRating,
    metrics: [
      { label: 'Meta & Map Fit', myScore: myBase.metaFit, enemyScore: enemyBase.metaFit },
      { label: 'Matchup Edge', myScore: myMatchupScore, enemyScore: enemyMatchupScore },
      { label: '3-Cat Synergy', myScore: myBase.synergy, enemyScore: enemyBase.synergy },
      { label: 'Draft Agency', myScore: myBase.agency, enemyScore: enemyBase.agency },
    ],
    targets,
    threats,
  };
}
