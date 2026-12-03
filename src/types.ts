export type BrawlerClass =
  | 'Damage Dealer'
  | 'Assassin'
  | 'Controller'
  | 'Marksman'
  | 'Tank'
  | 'Artillery'
  | 'Support';

export type TacticalCategory = 'Anti-Tank' | 'Aggressive' | 'Control';

export type PlaystyleRole =
  | 'Bruiser / Spawner'
  | 'Wall-Break Anti-Dive'
  | 'Zone Lockdown'
  | 'Backline Sniper'
  | 'Dive Assassin'
  | 'Artillery / Siege'
  | 'Tempo Playmaker'
  | 'Tank Shredder'
  | 'Support / Enabler'
  | 'Juggernaut Tank';

export interface MacroSpectrum {
  /** 0-200 score for forward pressure, dive, & lane aggression */
  aggression: number;
  /** 0-200 score for zone denial, poke, CC, & space control */
  control: number;
  /** 0-200 score for tank-shredding, % damage, & frontline punish */
  antiTank: number;
}

export interface CoreIdentity {
  playstyleRole: PlaystyleRole;
  macroSpectrum: MacroSpectrum;
  /** 1=Melee, 2=Short, 3=Mid, 4=Long, 5=Sniper */
  rangeTier: 1 | 2 | 3 | 4 | 5;
  /** 1=Chip, 5=Instant delete */
  burstDamage: 1 | 2 | 3 | 4 | 5;
  /** 1=Low/slow, 5=Relentless melt */
  sustainedDps: 1 | 2 | 3 | 4 | 5;
  /** 1=Very slow reload, 5=Very fast reload */
  reloadTempo: 1 | 2 | 3 | 4 | 5;
  /** 1=Squishy (<6000), 5=Mega Tank (>11000) */
  hpTier: 1 | 2 | 3 | 4 | 5;
  mobility: 'none' | 'speed' | 'dash' | 'jump';
  wallBreak: 'none' | 'gadget' | 'super' | 'main';
  throwOverWalls: boolean;
  pierce: boolean;
  percentHpDamage: boolean;
  hardCC: 'none' | 'slow' | 'knockback' | 'stun' | 'pull' | 'silence';
  antiDivePeel: 0 | 1 | 2 | 3;
  petSpawner: boolean;
  selfSustain: 0 | 1 | 2 | 3;
  teamHeal: 0 | 1 | 2 | 3;
  antiHeal: boolean;
  bushScout: boolean;
  safeMelt: 0 | 1 | 2 | 3;
  identitySummary: string;
}

export interface OlympicsMetrics {
  duel1v1: number;
  zonePresence: number;
  tankShred: number;
  heistDps: number;
  mobilityEscape: number;
  wallUtility: number;
  survivability: number;
}

export type GameMode =
  | 'Heist'
  | 'Knockout'
  | 'Brawl Ball'
  | 'Bounty'
  | 'Gem Grab'
  | 'Hot Zone';

export type PickOrder = '1st' | '2nd/3rd' | '4th/5th' | '6th';

export type MetaTier = 'S+' | 'S' | 'A' | 'B' | 'C';

export type ArchetypeTag =
  | 'anti-tank'
  | 'anti-dive'
  | 'dive'
  | 'wall-break'
  | 'thrower'
  | 'sniper'
  | 'safe-melter'
  | 'choke-control'
  | 'playmaker'
  | 'healer-support'
  | 'bush-scout'
  | 'aggro-tank'
  | 'poke'
  | 'crowd-control';

export interface BrawlerBuild {
  gadget: string;
  gadgetTip?: string;
  starPower: string;
  starPowerTip?: string;
  altGadget?: string;
  altStarPower?: string;
  gears: [string, string];
  note?: string;
}

export interface Brawler {
  id: string;
  name: string;
  brawlerClass: BrawlerClass;
  tacticalCategory: TacticalCategory;
  metaTier: MetaTier;
  /** Base meta weight 0-100 reflecting Nov 2026 Power 11 balance */
  metaScore: number;
  /** High-agency playmaker flag (Cordelius, Melodie, Starr Nova, Kaze, Angelo, etc.) */
  playmaker?: boolean;
  /** Recently buffed or meta-defining in Nov 2026 Brawl Vice season */
  metaNote?: string;
  /** Recently nerfed in Nov 2026 */
  nerfed?: boolean;
  /** Upcoming December 2026 preview flag (Rey, Ruby) */
  upcoming?: boolean;
  releaseWindow?: string;
  tags: ArchetypeTag[];
  /** Best modes (0-100 affinity) */
  modeAffinity: Record<GameMode, number>;
  /** Classes this brawler strongly counters */
  countersClasses: BrawlerClass[];
  /** Specific brawler IDs this brawler hard-counters */
  countersBrawlers?: string[];
  /** Specific brawler IDs that counter this brawler */
  weakToBrawlers?: string[];
  /** Default optimal Power 11 build */
  defaultBuild: BrawlerBuild;
  /** One-line tip when playing AGAINST this brawler */
  counterplayRule: string;
  /** Deep mechanical identity, 0-200 macro spectrum & playstyle role */
  coreIdentity?: CoreIdentity;
}

export interface RankedMap {
  id: string;
  name: string;
  mode: GameMode;
  openness: 'open' | 'balanced' | 'walled';
  bushDensity: 'low' | 'medium' | 'high';
  wallBreakValue: 'avoid' | 'situational' | 'high';
  topClasses: BrawlerClass[];
  /** Map-specific S/S+ brawlers (brawler IDs) */
  metaPicks: string[];
  /** Key tactical tags for this map */
  tacticalNotes: string;
  laneGuide: {
    left: string;
    mid: string;
    right: string;
    wallWarning: string;
  };
  winCondition: string;
}

export interface DraftState {
  mapId: string;
  pickOrder: PickOrder;
  bans: string[]; // up to 6 brawler IDs
  myPick: string | null; // user's own locked-in brawler (optional override)
  allies: (string | null)[]; // 2 ally slots
  enemies: (string | null)[]; // 3 enemy slots
}

export interface MatchupResult {
  opponent: Brawler;
  /** -100 to +100 advantage score (meta-adjusted) */
  score: number;
  /** Pure kit-vs-kit score (-95 to +95) independent of current balance patch */
  kitScore?: number;
  /** Meta + mode affinity delta applied on top of kitScore */
  metaDelta?: number;
  verdict: 'Hard Counter' | 'Favorable' | 'Even' | 'Unfavorable' | 'Hard Threat';
  summary: string;
  /** Detailed mechanical reasons from Core Identity interactions */
  traitReasons?: string[];
}

export type MatchOutcome = 'win_mvp' | 'win' | 'loss_mvp' | 'loss';
export type SetScore = '2-0' | '2-1' | '1-2' | '0-2';

export interface LoggedMatch {
  id: string;
  timestamp: number;
  mapId: string;
  pickOrder: PickOrder;
  myBrawlerId: string;
  allies: string[];
  enemies: string[];
  outcome: MatchOutcome;
  setScore?: SetScore;
  kills?: number;
  deaths?: number;
  damage?: number;
  notes?: string;
}

export interface ModeMasteryStat {
  mode: GameMode;
  games: number;
  wins: number;
  mvps: number;
  winRate: number;
}

export interface PersonalBrawlerStats {
  games: number;
  wins: number;
  mvps: number;
  winRate: number;
  totalKills: number;
  totalDeaths: number;
  kdGames: number;
  avgKda: number | null;
  avgDamage: number | null;
  masteryDelta: number; // -12 to +18 boost in draft scoring
  mapStats: Record<string, { games: number; wins: number; mvps: number }>;
}

export interface NemesisStat {
  enemyId: string;
  games: number;
  losses: number;
  wins: number;
  lossRate: number;
  mapLosses: Record<string, number>;
}

export interface Recommendation {
  brawler: Brawler;
  score: number;
  isPrime: boolean;
  isMetaPick: boolean;
  reasons: {
    mapFit: string;
    synergy: string;
    counter: string;
  };
  badges: string[];
}

export interface BanSuggestion {
  brawler: Brawler;
  reason: string;
}

export interface MatchPlaybook {
  targetBrawler: Brawler;
  teamComp: Brawler[];
  enemyComp: Brawler[];
  map: RankedMap;
  optimalBuild: {
    gadget: string;
    starPower: string;
    gears: [string, string];
    buildReasoning: string;
  };
  lanes: {
    left: { brawler: string; role: string };
    mid: { brawler: string; role: string };
    right: { brawler: string; role: string };
    wallWarning: string;
  };
  winCondition: string;
  enemyRules: {
    enemyName: string;
    enemyClass: BrawlerClass;
    rule: string;
  }[];
}
