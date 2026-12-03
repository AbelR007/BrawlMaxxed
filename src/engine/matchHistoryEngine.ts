import { BRAWLER_BY_ID } from '../data/brawlers';
import { MAP_BY_ID } from '../data/maps';
import { Brawler, GameMode, LoggedMatch, ModeMasteryStat, NemesisStat, PersonalBrawlerStats, PickOrder } from '../types';
import { computeMatchup, computeTeamCompComparison } from './matchupEngine';

export const HISTORY_STORAGE_KEY = 'brawlmaxxed_history_v1';

export interface SnakeSlot {
  key: string;
  slotType: 'myPick' | 'ally' | 'enemy';
  index: number;
  pickNum: number;
  label: string;
}

export function getSnakeDraftSequence(pickOrder: PickOrder): SnakeSlot[] {
  switch (pickOrder) {
    case '1st':
      return [
        { key: 'myPick', slotType: 'myPick', index: 0, pickNum: 1, label: 'Pick #1 • YOU' },
        { key: 'enemy-0', slotType: 'enemy', index: 0, pickNum: 2, label: 'Pick #2 • Enemy' },
        { key: 'enemy-1', slotType: 'enemy', index: 1, pickNum: 3, label: 'Pick #3 • Enemy' },
        { key: 'ally-0', slotType: 'ally', index: 0, pickNum: 4, label: 'Pick #4 • Ally' },
        { key: 'ally-1', slotType: 'ally', index: 1, pickNum: 5, label: 'Pick #5 • Ally' },
        { key: 'enemy-2', slotType: 'enemy', index: 2, pickNum: 6, label: 'Pick #6 • Enemy' },
      ];
    case '2nd/3rd':
      return [
        { key: 'enemy-0', slotType: 'enemy', index: 0, pickNum: 1, label: 'Pick #1 • Enemy' },
        { key: 'myPick', slotType: 'myPick', index: 0, pickNum: 2, label: 'Pick #2 • YOU' },
        { key: 'ally-0', slotType: 'ally', index: 0, pickNum: 3, label: 'Pick #3 • Ally' },
        { key: 'enemy-1', slotType: 'enemy', index: 1, pickNum: 4, label: 'Pick #4 • Enemy' },
        { key: 'enemy-2', slotType: 'enemy', index: 2, pickNum: 5, label: 'Pick #5 • Enemy' },
        { key: 'ally-1', slotType: 'ally', index: 1, pickNum: 6, label: 'Pick #6 • Ally' },
      ];
    case '4th/5th':
      return [
        { key: 'ally-0', slotType: 'ally', index: 0, pickNum: 1, label: 'Pick #1 • Ally' },
        { key: 'enemy-0', slotType: 'enemy', index: 0, pickNum: 2, label: 'Pick #2 • Enemy' },
        { key: 'enemy-1', slotType: 'enemy', index: 1, pickNum: 3, label: 'Pick #3 • Enemy' },
        { key: 'myPick', slotType: 'myPick', index: 0, pickNum: 4, label: 'Pick #4 • YOU' },
        { key: 'ally-1', slotType: 'ally', index: 1, pickNum: 5, label: 'Pick #5 • Ally' },
        { key: 'enemy-2', slotType: 'enemy', index: 2, pickNum: 6, label: 'Pick #6 • Enemy' },
      ];
    case '6th':
      return [
        { key: 'enemy-0', slotType: 'enemy', index: 0, pickNum: 1, label: 'Pick #1 • Enemy' },
        { key: 'ally-0', slotType: 'ally', index: 0, pickNum: 2, label: 'Pick #2 • Ally' },
        { key: 'ally-1', slotType: 'ally', index: 1, pickNum: 3, label: 'Pick #3 • Ally' },
        { key: 'enemy-1', slotType: 'enemy', index: 1, pickNum: 4, label: 'Pick #4 • Enemy' },
        { key: 'enemy-2', slotType: 'enemy', index: 2, pickNum: 5, label: 'Pick #5 • Enemy' },
        { key: 'myPick', slotType: 'myPick', index: 0, pickNum: 6, label: 'Pick #6 • YOU (Last)' },
      ];
  }
}

export function loadMatchHistory(): LoggedMatch[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMatchHistory(history: LoggedMatch[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // ignore storage quota errors
  }
}

export function computePersonalStats(
  history: LoggedMatch[]
): Record<string, PersonalBrawlerStats> {
  const rawMap: Record<
    string,
    {
      games: number;
      wins: number;
      mvps: number;
      points: number;
      totalKills: number;
      totalDeaths: number;
      kdGames: number;
      totalDamage: number;
      dmgGames: number;
      mapStats: Record<string, { games: number; wins: number; mvps: number }>;
    }
  > = {};

  for (const m of history) {
    const id = m.myBrawlerId;
    if (!rawMap[id]) {
      rawMap[id] = {
        games: 0,
        wins: 0,
        mvps: 0,
        points: 0,
        totalKills: 0,
        totalDeaths: 0,
        kdGames: 0,
        totalDamage: 0,
        dmgGames: 0,
        mapStats: {},
      };
    }
    const entry = rawMap[id];
    entry.games += 1;

    // 1. KDA Contribution
    if (typeof m.kills === 'number' && typeof m.deaths === 'number') {
      entry.totalKills += m.kills;
      entry.totalDeaths += m.deaths;
      entry.kdGames += 1;
      const kda = m.kills / Math.max(1, m.deaths);
      if (kda >= 3) entry.points += 1.5;
      else if (kda >= 2) entry.points += 0.75;
      else if (kda < 0.8) entry.points -= 0.8;
    }

    // 2. Damage Contribution (e.g. 75k+ / 95k+ carry output)
    if (typeof m.damage === 'number' && m.damage > 0) {
      entry.totalDamage += m.damage;
      entry.dmgGames += 1;
      if (m.damage >= 95000) entry.points += 2.0;
      else if (m.damage >= 70000) entry.points += 1.2;
      else if (m.damage < 25000) entry.points -= 0.5;
    }

    if (!entry.mapStats[m.mapId]) {
      entry.mapStats[m.mapId] = { games: 0, wins: 0, mvps: 0 };
    }
    const ms = entry.mapStats[m.mapId];
    ms.games += 1;

    // 3. Set Score (2-0 / 2-1 / 1-2 / 0-2) + Outcome + MVP
    const isWin = m.outcome === 'win' || m.outcome === 'win_mvp';
    const isMvp = m.outcome === 'win_mvp' || m.outcome === 'loss_mvp';

    if (isWin) {
      entry.wins += 1;
      ms.wins += 1;
      if (m.setScore === '2-0') entry.points += 4.0;
      else if (m.setScore === '2-1') entry.points += 2.5;
      else entry.points += 3.0;
    } else {
      if (m.setScore === '1-2') entry.points -= 1.2;
      else if (m.setScore === '0-2') entry.points -= 3.5;
      else entry.points -= 2.5;
    }

    if (isMvp) {
      entry.mvps += 1;
      ms.mvps += 1;
      entry.points += isWin ? 2.0 : 3.0; // MVP in a loss proves personal mastery despite comp loss
    }

    // 4. Upset / Underdog Bonus
    if (isWin && m.enemies.length > 0) {
      const edge = getMatchCompEdge(m);
      if (edge <= -5) {
        entry.points += 2.5;
      }
    }
  }

  const result: Record<string, PersonalBrawlerStats> = {};
  for (const [id, entry] of Object.entries(rawMap)) {
    const winRate = entry.games > 0 ? Math.round((entry.wins / entry.games) * 100) : 0;
    const avgKda =
      entry.kdGames > 0
        ? Math.round((entry.totalKills / Math.max(1, entry.totalDeaths)) * 100) / 100
        : null;
    const avgDamage =
      entry.dmgGames > 0 ? Math.round(entry.totalDamage / entry.dmgGames) : null;
    const rawDelta = (entry.points / (entry.games + 1.5)) * 4;
    const masteryDelta = Math.max(-12, Math.min(18, Math.round(rawDelta)));

    result[id] = {
      games: entry.games,
      wins: entry.wins,
      mvps: entry.mvps,
      winRate,
      totalKills: entry.totalKills,
      totalDeaths: entry.totalDeaths,
      kdGames: entry.kdGames,
      avgKda,
      avgDamage,
      masteryDelta,
      mapStats: entry.mapStats,
    };
  }

  return result;
}

export function computeNemesisStats(
  history: LoggedMatch[]
): Record<string, NemesisStat> {
  const raw: Record<
    string,
    { games: number; losses: number; wins: number; mapLosses: Record<string, number> }
  > = {};

  for (const m of history) {
    const isLoss = m.outcome === 'loss' || m.outcome === 'loss_mvp';
    for (const enemyId of m.enemies) {
      if (!raw[enemyId]) {
        raw[enemyId] = { games: 0, losses: 0, wins: 0, mapLosses: {} };
      }
      raw[enemyId].games += 1;
      if (isLoss) {
        raw[enemyId].losses += 1;
        raw[enemyId].mapLosses[m.mapId] = (raw[enemyId].mapLosses[m.mapId] ?? 0) + 1;
      } else {
        raw[enemyId].wins += 1;
      }
    }
  }

  const out: Record<string, NemesisStat> = {};
  for (const [enemyId, r] of Object.entries(raw)) {
    out[enemyId] = {
      enemyId,
      games: r.games,
      losses: r.losses,
      wins: r.wins,
      lossRate: r.games > 0 ? Math.round((r.losses / r.games) * 100) : 0,
      mapLosses: r.mapLosses,
    };
  }
  return out;
}

export function getMapMasteryBonus(
  stats: Record<string, PersonalBrawlerStats>,
  brawlerId: string,
  mapId: string
): number {
  const s = stats[brawlerId];
  if (!s) return 0;
  const rawMap = stats[brawlerId]?.mapStats[mapId];
  if (!rawMap || rawMap.games === 0) return 0;
  const mapWr = rawMap.wins / rawMap.games;
  const mvpBoost = rawMap.mvps * 2;
  const raw = (mapWr - 0.5) * 14 + mvpBoost;
  return Math.max(-8, Math.min(12, Math.round(raw)));
}

const ALL_MODES: GameMode[] = ['Heist', 'Knockout', 'Brawl Ball', 'Bounty', 'Gem Grab', 'Hot Zone'];

export function computeModeMastery(history: LoggedMatch[]): ModeMasteryStat[] {
  const acc: Record<GameMode, { games: number; wins: number; mvps: number }> = {
    Heist: { games: 0, wins: 0, mvps: 0 },
    Knockout: { games: 0, wins: 0, mvps: 0 },
    'Brawl Ball': { games: 0, wins: 0, mvps: 0 },
    Bounty: { games: 0, wins: 0, mvps: 0 },
    'Gem Grab': { games: 0, wins: 0, mvps: 0 },
    'Hot Zone': { games: 0, wins: 0, mvps: 0 },
  };

  for (const m of history) {
    const mode = MAP_BY_ID[m.mapId]?.mode;
    if (!mode) continue;
    acc[mode].games += 1;
    if (m.outcome === 'win' || m.outcome === 'win_mvp') acc[mode].wins += 1;
    if (m.outcome === 'win_mvp' || m.outcome === 'loss_mvp') acc[mode].mvps += 1;
  }

  return ALL_MODES.map((mode) => {
    const s = acc[mode];
    return {
      mode,
      games: s.games,
      wins: s.wins,
      mvps: s.mvps,
      winRate: s.games > 0 ? Math.round((s.wins / s.games) * 100) : 0,
    };
  });
}

export function detectLossStreak(history: LoggedMatch[]): number {
  let streak = 0;
  for (const m of history) {
    if (m.outcome === 'loss' || m.outcome === 'loss_mvp') {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function getMatchCompEdge(match: LoggedMatch): number {
  const mine = BRAWLER_BY_ID[match.myBrawlerId];
  const map = MAP_BY_ID[match.mapId];
  if (!mine || !map || match.enemies.length === 0) return 0;
  const myTeam = [mine, ...match.allies.map((id) => BRAWLER_BY_ID[id]).filter((b): b is Brawler => Boolean(b))];
  const enemyTeam = match.enemies.map((id) => BRAWLER_BY_ID[id]).filter((b): b is Brawler => Boolean(b));
  return computeTeamCompComparison(myTeam, enemyTeam, map, mine).advantageDelta;
}

export function analyzeMatchPostMortem(match: LoggedMatch): string {
  const mine = BRAWLER_BY_ID[match.myBrawlerId];
  const map = MAP_BY_ID[match.mapId];
  if (!mine) return 'Log brawler & enemy picks for automated post-match diagnosis.';

  const enemies = match.enemies.map((id) => BRAWLER_BY_ID[id]).filter(Boolean);
  const hardThreats = enemies.filter((e) => computeMatchup(mine, e, map).score <= -12);
  const hardTargets = enemies.filter((e) => computeMatchup(mine, e, map).score >= 12);

  const isWin = match.outcome === 'win' || match.outcome === 'win_mvp';
  const hasKD = typeof match.kills === 'number' && typeof match.deaths === 'number';
  const kda = hasKD ? match.kills! / Math.max(1, match.deaths!) : null;

  if (isWin) {
    if (match.outcome === 'win_mvp') {
      return hardTargets.length > 0
        ? `Carry performance (${kda !== null ? `${kda.toFixed(2)} KDA` : 'MVP'})—exploited favorable matchup into ${hardTargets.map((e) => e.name).join(', ')}.`
        : `High-agency MVP carry on ${map?.name ?? 'this map'}. Prioritize ${mine.name} in similar drafts.`;
    }
    return hardThreats.length > 0
      ? `Disciplined win despite ${hardThreats.map((e) => e.name).join(', ')} threat(s)—good spacing.`
      : `Solid macro execution on ${map?.name ?? 'this map'}.`;
  }

  // Loss diagnostics
  if (match.outcome === 'loss_mvp') {
    return `You outperformed your team (${kda !== null ? `${kda.toFixed(2)} KDA` : 'MVP'})—comp lacked synergy or allies fed ${hardThreats[0]?.name ?? 'enemy win-con'}.`;
  }
  if (hardThreats.length > 0) {
    return `Drafted ${mine.tacticalCategory} into ${hardThreats.map((e) => e.name).join(' & ')} (${hardThreats[0].counterplayRule})`;
  }
  if (hasKD && match.deaths! >= 5) {
    return `High deaths (${match.deaths}D)—avoid over-extending in ${map?.mode ?? 'lane'} and save Gadget for peel.`;
  }
  return `Tough ${map?.mode ?? 'match'}—review lane assignment or ban ${enemies[0]?.name ?? 'top enemy threat'} next time.`;
}
