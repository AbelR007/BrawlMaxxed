import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Ban,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Crosshair,
  History,
  RotateCcw,
  Search,
  Settings2,
  Shield,
  ShieldAlert,
  Skull,
  Swords,
  Timer,
  TrendingUp,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AddMatchModal } from './components/AddMatchModal';
import { AnalyticsPage } from './components/AnalyticsPage';
import { BrawlerSearchInput } from './components/BrawlerSearchInput';
import { MatchupLabPage } from './components/MatchupLabPage';
import { MatchupOverviewPanel } from './components/MatchupOverviewPanel';
import { PlaybookPanel } from './components/PlaybookPanel';
import { CategoryBadge, PrimeBadge, TierBadge } from './components/PrimeBadge';
import { PrimeRosterModal } from './components/PrimeRosterModal';
import { QuickStatPad } from './components/QuickStatPad';
import { TeamCompMetrics } from './components/TeamCompMetrics';
import { ACTIVE_BRAWLERS, BRAWLER_BY_ID, DEFAULT_PRIME_ROSTER } from './data/brawlers';
import { MAP_BY_ID, RANKED_MAPS } from './data/maps';
import { generateMatchPlaybook, getDraftRecommendations } from './engine/draftEngine';
import { computeTeamCompComparison } from './engine/matchupEngine';
import {
  computeNemesisStats,
  computePersonalStats,
  detectLossStreak,
  getSnakeDraftSequence,
  loadMatchHistory,
  saveMatchHistory,
} from './engine/matchHistoryEngine';
import {
  dbClearAllMatches,
  dbDeleteMatch,
  dbGetAllMatches,
  dbReplaceAllMatches,
  dbUpsertMatch,
  initSqliteDb,
} from './engine/sqliteDb';
import { Brawler, DraftState, LoggedMatch, MatchOutcome, PickOrder, SetScore } from './types';

const STORAGE_KEY = 'brawl_draft_pro_prime_v1';

const PICK_ORDERS: { value: PickOrder; label: string }[] = [
  { value: '1st', label: '1st Pick' },
  { value: '2nd/3rd', label: '2nd/3rd' },
  { value: '4th/5th', label: '4th/5th' },
  { value: '6th', label: '6th Last' },
];

function loadInitialPrime(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((id) => typeof id === 'string' && BRAWLER_BY_ID[id]);
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_PRIME_ROSTER;
}

export function App() {
  const [primeIds, setPrimeIds] = useState<string[]>(loadInitialPrime);
  const [primeModalOpen, setPrimeModalOpen] = useState(false);
  const [addMatchModalOpen, setAddMatchModalOpen] = useState(false);
  const [activePage, setActivePage] = useState<'draft' | 'analytics' | 'lab'>('draft');
  const [mobileTab, setMobileTab] = useState<'draft' | 'picks'>('draft');

  const [sqliteReady, setSqliteReady] = useState(false);
  const [matchHistory, setMatchHistory] = useState<LoggedMatch[]>(loadMatchHistory);
  const [logToast, setLogToast] = useState<string | null>(null);
  const [logKills, setLogKills] = useState(5);
  const [logDeaths, setLogDeaths] = useState(2);
  const [logDamage, setLogDamage] = useState(65000);
  const [logMvp, setLogMvp] = useState(false);

  // 15s Ranked Draft Timer Mode
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15);

  const [draft, setDraft] = useState<DraftState>({
    mapId: 'hard-rock-mine',
    pickOrder: '1st',
    bans: [],
    myPick: null,
    allies: [null, null],
    enemies: [null, null, null],
  });

  // Keyboard-friendly Map combobox
  const [mapQuery, setMapQuery] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  const [mapActiveIdx, setMapActiveIdx] = useState(0);

  // Refs for Snake-Draft Auto-Advance Focus
  const slotInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Single Unified Right-Side Inspector Tab (zero vertical clutter)
  const [inspectorTab, setInspectorTab] = useState<'comp' | 'playbook' | 'matrix'>('comp');
  const [inspectedId, setInspectedId] = useState<string | null>(null);

  // Initialize SQLite WASM DB on mount
  useEffect(() => {
    let active = true;
    initSqliteDb()
      .then(() => {
        if (!active) return;
        setSqliteReady(true);
        const rows = dbGetAllMatches();
        setMatchHistory(rows);
      })
      .catch(() => {
        // Fallback to localStorage JSON seamlessly
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(primeIds));
    } catch {
      // ignore
    }
  }, [primeIds]);

  useEffect(() => {
    saveMatchHistory(matchHistory);
  }, [matchHistory]);

  useEffect(() => {
    if (!timerEnabled) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerEnabled]);

  const personalStats = useMemo(() => computePersonalStats(matchHistory), [matchHistory]);
  const nemesisStats = useMemo(() => computeNemesisStats(matchHistory), [matchHistory]);
  const lossStreak = useMemo(() => detectLossStreak(matchHistory), [matchHistory]);
  const primeSet = useMemo(() => new Set(primeIds), [primeIds]);
  const currentMap = MAP_BY_ID[draft.mapId] ?? RANKED_MAPS[0];
  const snakeSequence = useMemo(() => getSnakeDraftSequence(draft.pickOrder), [draft.pickOrder]);

  const topComfortPick = useMemo(() => {
    const entries = Object.entries(personalStats)
      .filter(([, s]) => s.wins >= 1 && s.masteryDelta > 0)
      .sort((a, b) => b[1].masteryDelta - a[1].masteryDelta);
    return entries[0] ? BRAWLER_BY_ID[entries[0][0]] : null;
  }, [personalStats]);

  const excludedIds = useMemo(() => {
    const set = new Set<string>(draft.bans);
    if (draft.myPick) set.add(draft.myPick);
    draft.allies.forEach((id) => id && set.add(id));
    draft.enemies.forEach((id) => id && set.add(id));
    return set;
  }, [draft]);

  const filteredMaps = useMemo(() => {
    const q = mapQuery.trim().toLowerCase();
    if (!q) return RANKED_MAPS;
    return RANKED_MAPS.filter(
      (m) => m.name.toLowerCase().includes(q) || m.mode.toLowerCase().includes(q)
    );
  }, [mapQuery]);

  const { recommendations, topBans } = useMemo(
    () => getDraftRecommendations(draft, primeIds, false, personalStats, nemesisStats),
    [draft, primeIds, personalStats, nemesisStats]
  );

  const activeNemeses = useMemo(() => {
    return draft.enemies
      .filter((id): id is string => Boolean(id))
      .map((id) => nemesisStats[id])
      .filter((n) => n && n.losses >= 2 && n.lossRate >= 50);
  }, [draft.enemies, nemesisStats]);

  const myPickBrawler = draft.myPick ? BRAWLER_BY_ID[draft.myPick] : null;
  const alliesRemaining = draft.allies.filter((id) => !id).length;
  const allSixPicked = Boolean(
    draft.myPick && draft.allies.every(Boolean) && draft.enemies.every(Boolean)
  );
  const enemyBrawlers = useMemo(
    () =>
      draft.enemies
        .map((id) => (id ? BRAWLER_BY_ID[id] : undefined))
        .filter((b): b is Brawler => Boolean(b)),
    [draft.enemies]
  );

  const targetBrawler: Brawler | null = useMemo(() => {
    if (inspectedId && BRAWLER_BY_ID[inspectedId]) return BRAWLER_BY_ID[inspectedId];
    if (myPickBrawler) return myPickBrawler;
    return recommendations[0]?.brawler ?? null;
  }, [inspectedId, myPickBrawler, recommendations]);

  const myTeamBrawlers = useMemo(() => {
    const ids = [draft.myPick, ...draft.allies].filter((id): id is string => Boolean(id));
    const list = ids.map((id) => BRAWLER_BY_ID[id]).filter((b): b is Brawler => Boolean(b));
    if (list.length === 0 && recommendations[0]) return [recommendations[0].brawler];
    return list;
  }, [draft.myPick, draft.allies, recommendations]);

  const compComparison = useMemo(
    () => computeTeamCompComparison(myTeamBrawlers, enemyBrawlers, currentMap, targetBrawler),
    [myTeamBrawlers, enemyBrawlers, currentMap, targetBrawler]
  );

  const playbook = useMemo(() => {
    if (!targetBrawler) return null;
    return generateMatchPlaybook(targetBrawler, draft);
  }, [targetBrawler, draft]);

  // Global Hotkeys: Alt+1, Alt+2, Alt+3 to lock Recommendation #1/#2/#3 into My Pick
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === '1' && recommendations[0]) {
        e.preventDefault();
        handleSetMyPick(recommendations[0].brawler);
      } else if (e.key === '2' && recommendations[1]) {
        e.preventDefault();
        handleSetMyPick(recommendations[1].brawler);
      } else if (e.key === '3' && recommendations[2]) {
        e.preventDefault();
        handleSetMyPick(recommendations[2].brawler);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recommendations]);

  const advanceToNextSlot = (currentKey: string) => {
    if (timerEnabled) setSecondsLeft(15);
    const idx = snakeSequence.findIndex((s) => s.key === currentKey);
    if (idx === -1) return;
    setTimeout(() => {
      for (let i = idx + 1; i < snakeSequence.length; i++) {
        const nextKey = snakeSequence[i].key;
        const el = slotInputRefs.current[nextKey];
        if (el) {
          el.focus();
          break;
        }
      }
    }, 30);
  };

  const handleAddBan = (brawler: Brawler) => {
    if (draft.bans.length >= 6 || excludedIds.has(brawler.id)) return;
    setDraft((prev) => ({ ...prev, bans: [...prev.bans, brawler.id] }));
  };

  const handleRemoveBan = (id: string) => {
    setDraft((prev) => ({ ...prev, bans: prev.bans.filter((b) => b !== id) }));
  };

  const handleSetMyPick = (brawler: Brawler | null, slotKey?: string) => {
    setDraft((prev) => ({ ...prev, myPick: brawler ? brawler.id : null }));
    if (brawler) {
      setInspectedId(brawler.id);
      setInspectorTab('playbook'); // Auto-switch to How To Play once your brawler is locked!
      if (slotKey) advanceToNextSlot(slotKey);
    } else {
      setInspectedId(null);
      setInspectorTab('comp');
    }
  };

  const handleSetAlly = (index: number, brawler: Brawler | null, slotKey?: string) => {
    setDraft((prev) => {
      const next = [...prev.allies];
      next[index] = brawler ? brawler.id : null;
      return { ...prev, allies: next };
    });
    if (brawler && slotKey) advanceToNextSlot(slotKey);
  };

  const handleSetEnemy = (index: number, brawler: Brawler | null, slotKey?: string) => {
    setDraft((prev) => {
      const next = [...prev.enemies];
      next[index] = brawler ? brawler.id : null;
      return { ...prev, enemies: next };
    });
    if (brawler && slotKey) advanceToNextSlot(slotKey);
  };

  const handleResetDraft = () => {
    setDraft((prev) => ({
      ...prev,
      bans: [],
      myPick: null,
      allies: [null, null],
      enemies: [null, null, null],
    }));
    setInspectedId(null);
    if (timerEnabled) setSecondsLeft(15);
  };

  const handleLogMatch = (setScore: SetScore, outcome: MatchOutcome) => {
    const played = myPickBrawler ?? recommendations[0]?.brawler;
    if (!played) return;

    const entry: LoggedMatch = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      mapId: draft.mapId,
      pickOrder: draft.pickOrder,
      myBrawlerId: played.id,
      allies: draft.allies.filter((id): id is string => Boolean(id)),
      enemies: draft.enemies.filter((id): id is string => Boolean(id)),
      outcome,
      setScore,
      kills: logKills,
      deaths: logDeaths,
      ...(logDamage > 0 ? { damage: logDamage } : {}),
    };

    if (sqliteReady) {
      setMatchHistory(dbUpsertMatch(entry));
    } else {
      setMatchHistory((prev) => [entry, ...prev]);
    }

    setLogMvp(false);
    setLogToast(
      `Saved ${setScore} ${logMvp ? '(MVP) ' : ''}on ${played.name} (${logKills}K/${logDeaths}D${
        logDamage > 0 ? ` • ${Math.round(logDamage / 1000)}k` : ''
      })`
    );
    setTimeout(() => setLogToast(null), 3500);
  };

  const handleInsertCustomMatch = (entry: LoggedMatch) => {
    if (sqliteReady) {
      setMatchHistory(dbUpsertMatch(entry));
    } else {
      setMatchHistory((prev) => [entry, ...prev]);
    }
  };

  const handleUpdateMatch = (updated: LoggedMatch) => {
    if (sqliteReady) {
      setMatchHistory(dbUpsertMatch(updated));
    } else {
      setMatchHistory((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    }
  };

  const handleDeleteMatch = (id: string) => {
    if (sqliteReady) {
      setMatchHistory(dbDeleteMatch(id));
    } else {
      setMatchHistory((prev) => prev.filter((m) => m.id !== id));
    }
  };

  const handleImportHistory = (matches: LoggedMatch[]) => {
    if (sqliteReady) {
      setMatchHistory(dbReplaceAllMatches(matches));
    } else {
      setMatchHistory(matches);
    }
  };

  const handleClearHistory = () => {
    if (sqliteReady) {
      setMatchHistory(dbClearAllMatches());
    } else {
      setMatchHistory([]);
    }
  };

  const openInspector = (tab: 'comp' | 'playbook' | 'matrix', brawlerId?: string) => {
    if (brawlerId) setInspectedId(brawlerId);
    setInspectorTab(tab);
    setMobileTab('picks');
  };

  return (
    <div className="min-h-screen bg-[#0D0F13] text-slate-100">
      {/* Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0D0F13]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
              <Crosshair className="h-4 w-4" />
            </div>
            <h1 className="text-sm font-extrabold tracking-tight text-white sm:text-base">
              BRAWLMAXXED
            </h1>
            <span className="hidden rounded border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-slate-400 sm:inline-flex">
              NOV 2026 • {ACTIVE_BRAWLERS.length} BRAWLERS
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                setTimerEnabled((v) => !v);
                setSecondsLeft(15);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono-tech text-xs font-bold transition-colors ${
                !timerEnabled
                  ? 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                  : secondsLeft <= 3
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                  : secondsLeft <= 6
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                  : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              <Timer className="h-3.5 w-3.5" />
              {timerEnabled ? `${secondsLeft}s` : '15s Timer'}
            </button>
            <div className="flex rounded-lg border border-slate-800 bg-[#0B0D11] p-0.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setActivePage('draft')}
                className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                  activePage === 'draft'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Draft Coach
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setActivePage('analytics')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                  activePage === 'analytics'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Analytics & DB ({matchHistory.length})
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setActivePage('lab')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                  activePage === 'lab'
                    ? 'bg-violet-500/20 text-violet-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Swords className="h-3.5 w-3.5" />
                Matchup Lab
              </button>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPrimeModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:border-amber-400/40"
            >
              <Settings2 className="h-3.5 w-3.5" />
              PRIME ({primeIds.length})
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={handleResetDraft}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Mobile Tabs (only on Draft Coach page) */}
        {activePage === 'draft' && (
          <div className="grid grid-cols-2 border-t border-slate-800 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileTab('draft')}
              className={`py-2 text-xs font-bold uppercase tracking-wider ${
                mobileTab === 'draft'
                  ? 'border-b-2 border-cyan-400 bg-cyan-500/10 text-cyan-300'
                  : 'text-slate-400'
              }`}
            >
              1. Snake Draft
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('picks')}
              className={`py-2 text-xs font-bold uppercase tracking-wider ${
                mobileTab === 'picks'
                  ? 'border-b-2 border-amber-400 bg-amber-500/10 text-amber-300'
                  : 'text-slate-400'
              }`}
            >
              2. Coach & Intel
            </button>
          </div>
        )}
      </header>

      {activePage === 'lab' ? (
        <MatchupLabPage />
      ) : activePage === 'analytics' ? (
        <AnalyticsPage
          sqliteReady={sqliteReady}
          history={matchHistory}
          stats={personalStats}
          nemesisStats={nemesisStats}
          onOpenAddMatch={() => setAddMatchModalOpen(true)}
          onUpdateMatch={handleUpdateMatch}
          onDeleteMatch={handleDeleteMatch}
          onImportHistory={handleImportHistory}
          onClearHistory={handleClearHistory}
        />
      ) : (
      <main className="mx-auto grid max-w-[1400px] gap-5 p-4 lg:grid-cols-12">
        {/* LEFT COLUMN: Linear Snake-Draft Flow */}
        <section
          className={`space-y-3 lg:col-span-5 ${
            mobileTab === 'draft' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* 1. Map */}
          <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-3.5">
            <div className="mb-1.5 flex items-center justify-between">
              <label className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-slate-400">
                1. Map
              </label>
              <span className="text-[11px] font-medium text-cyan-300">
                {currentMap.mode} • {currentMap.openness}
              </span>
            </div>

            <div className="relative">
              <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0B0D11] px-2.5 py-2 focus-within:border-cyan-500/60">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <input
                  type="text"
                  value={mapOpen ? mapQuery : `${currentMap.name} (${currentMap.mode})`}
                  onFocus={() => {
                    setMapOpen(true);
                    setMapQuery('');
                    setMapActiveIdx(0);
                  }}
                  onBlur={() => setTimeout(() => setMapOpen(false), 120)}
                  onChange={(e) => {
                    setMapQuery(e.target.value);
                    setMapOpen(true);
                    setMapActiveIdx(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setMapActiveIdx((i) => Math.min(i + 1, filteredMaps.length - 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setMapActiveIdx((i) => Math.max(i - 1, 0));
                    } else if (e.key === 'Enter' && filteredMaps[mapActiveIdx]) {
                      e.preventDefault();
                      setDraft((prev) => ({ ...prev, mapId: filteredMaps[mapActiveIdx].id }));
                      setMapOpen(false);
                      setMapQuery('');
                    } else if (e.key === 'Escape') {
                      setMapOpen(false);
                      setMapQuery('');
                    }
                  }}
                  placeholder="Type map name..."
                  className="w-full bg-transparent text-xs font-bold text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              {mapOpen && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-700 bg-[#12151E] p-1 shadow-2xl">
                  {filteredMaps.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      tabIndex={-1}
                      onMouseEnter={() => setMapActiveIdx(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setDraft((prev) => ({ ...prev, mapId: m.id }));
                        setMapOpen(false);
                        setMapQuery('');
                      }}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs ${
                        idx === mapActiveIdx
                          ? 'bg-cyan-500/20 font-bold text-cyan-200'
                          : 'text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <span>{m.name}</span>
                      <span className="font-mono-tech text-[10px] text-slate-400">{m.mode}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 2. Pick Order */}
          <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-3.5">
            <div className="mb-2 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-slate-400">
              2. My Pick Slot
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {PICK_ORDERS.map((po) => {
                const active = draft.pickOrder === po.value;
                return (
                  <button
                    key={po.value}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, pickOrder: po.value }))}
                    className={`rounded-lg border px-2 py-1.5 text-center text-xs font-semibold transition-colors ${
                      active
                        ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-[#0B0D11] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {po.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Bans */}
          <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <Ban className="h-3.5 w-3.5 text-rose-400" />
                3. Bans ({draft.bans.length}/6)
              </span>
            </div>

            {draft.bans.length < 6 && (
              <BrawlerSearchInput
                placeholder="Ban brawler (e.g. mrp, ang, nor)..."
                excludedIds={excludedIds}
                primeIds={primeSet}
                keepOpenOnSelect
                onSelect={handleAddBan}
              />
            )}

            {draft.bans.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {draft.bans.map((id) => {
                  const b = BRAWLER_BY_ID[id];
                  if (!b) return null;
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-xs font-medium text-rose-200"
                    >
                      {b.name}
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => handleRemoveBan(id)}
                        className="text-rose-400 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {topBans.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-2">
                <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Shield className="h-3 w-3 text-rose-400" />
                  Best Bans:
                </span>
                {topBans.map((ban) => (
                  <button
                    key={ban.brawler.id}
                    type="button"
                    tabIndex={-1}
                    disabled={draft.bans.length >= 6}
                    onClick={() => handleAddBan(ban.brawler)}
                    title={ban.reason}
                    className="rounded border border-slate-800 bg-[#0B0D11] px-2 py-0.5 text-[11px] font-semibold text-rose-300 hover:border-rose-500/40 disabled:opacity-40"
                  >
                    + {ban.brawler.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 4. Snake-Ordered Draft Picks */}
          <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-slate-400">
                4. Snake Draft ({draft.pickOrder})
              </span>
              <span className="text-[10px] text-slate-500">Enter auto-advances</span>
            </div>

            <div className="space-y-2">
              {snakeSequence.map((slot) => {
                const currentId =
                  slot.slotType === 'myPick'
                    ? draft.myPick
                    : slot.slotType === 'ally'
                    ? draft.allies[slot.index]
                    : draft.enemies[slot.index];
                const b = currentId ? BRAWLER_BY_ID[currentId] : null;

                const accentClass =
                  slot.slotType === 'myPick'
                    ? 'border-amber-400/40 bg-amber-500/10'
                    : slot.slotType === 'ally'
                    ? 'border-cyan-500/35 bg-cyan-500/10'
                    : 'border-rose-500/35 bg-rose-500/10';

                const labelColor =
                  slot.slotType === 'myPick'
                    ? 'text-amber-300'
                    : slot.slotType === 'ally'
                    ? 'text-cyan-300'
                    : 'text-rose-300';

                const Icon =
                  slot.slotType === 'myPick'
                    ? UserCheck
                    : slot.slotType === 'ally'
                    ? Users
                    : Swords;

                return (
                  <div key={slot.key} className="grid grid-cols-12 items-center gap-2">
                    <div
                      className={`col-span-4 flex items-center gap-1.5 font-mono-tech text-[11px] font-semibold ${labelColor}`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{slot.label}</span>
                    </div>

                    <div className="col-span-8">
                      {b ? (
                        <div
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${accentClass}`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">{b.name}</span>
                            <CategoryBadge category={b.tacticalCategory} />
                          </div>
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => {
                              if (slot.slotType === 'myPick') handleSetMyPick(null);
                              else if (slot.slotType === 'ally') handleSetAlly(slot.index, null);
                              else handleSetEnemy(slot.index, null);
                            }}
                            className="rounded p-0.5 text-slate-400 hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <BrawlerSearchInput
                          placeholder={`Select ${slot.label}...`}
                          excludedIds={excludedIds}
                          primeIds={primeSet}
                          inputRefCallback={(el) => {
                            slotInputRefs.current[slot.key] = el;
                          }}
                          onSelect={(sel) => {
                            if (slot.slotType === 'myPick') handleSetMyPick(sel, slot.key);
                            else if (slot.slotType === 'ally') handleSetAlly(slot.index, sel, slot.key);
                            else handleSetEnemy(slot.index, sel, slot.key);
                          }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. Log Match Result (Zero-Typing Sliders + Best-of-3 Set Score) */}
          <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <Award className="h-3.5 w-3.5 text-amber-400" />
                5. Log Result ({myPickBrawler?.name ?? recommendations[0]?.brawler.name ?? 'Pick'})
              </span>
              <button
                type="button"
                onClick={() => setAddMatchModalOpen(true)}
                className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300"
              >
                + Add Old Match
              </button>
            </div>

            <QuickStatPad
              kills={logKills}
              deaths={logDeaths}
              damage={logDamage}
              isMvp={logMvp}
              onChangeKills={setLogKills}
              onChangeDeaths={setLogDeaths}
              onChangeDamage={setLogDamage}
              onToggleMvp={() => setLogMvp((v) => !v)}
              onSubmitSet={handleLogMatch}
            />

            {logToast && (
              <div className="mt-2 flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {logToast}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Clean, Minimalist 2-Zone Coach */}
        <section
          className={`space-y-4 lg:col-span-7 ${
            mobileTab === 'picks' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Calm Status Alerts (only shown when triggered) */}
          {(lossStreak >= 2 || activeNemeses.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {lossStreak >= 2 && (
                <div className="flex flex-1 items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    <strong>Tilt Guard ({lossStreak}L streak):</strong>{' '}
                    {topComfortPick
                      ? `Stick to comfort pick ${topComfortPick.name}.`
                      : 'Lock your highest-comfort PRIME brawler.'}
                  </span>
                </div>
              )}
              {activeNemeses.length > 0 && (
                <div className="flex flex-1 items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  <Skull className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>
                    <strong>Nemesis:</strong>{' '}
                    {activeNemeses
                      .map((n) => `${BRAWLER_BY_ID[n.enemyId]?.name} (${n.wins}W-${n.losses}L)`)
                      .join(', ')}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Zone 1: Dynamic Phase-Aware Top Card */}
          {!myPickBrawler ? (
            /* PHASE 1: Pre-Pick — Show Top 3 + #4–#10 Options */
            <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800/80 pb-3">
                <div>
                  <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <Zap className="h-3.5 w-3.5 text-amber-400" />
                    Top 3 Picks • {currentMap.name}
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    {recommendations.slice(0, 3).map((rec, idx) => (
                      <button
                        key={rec.brawler.id}
                        type="button"
                        onClick={() => openInspector('playbook', rec.brawler.id)}
                        className="group flex items-baseline gap-1.5 text-left"
                        title={`Alt+${idx + 1} to lock ${rec.brawler.name}`}
                      >
                        <span
                          className={`font-mono-tech text-xs font-bold ${
                            idx === 0 ? 'text-amber-400' : 'text-slate-500'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span
                          className={`font-extrabold tracking-tight transition-colors group-hover:text-cyan-300 ${
                            idx === 0 ? 'text-2xl text-white sm:text-3xl' : 'text-lg text-slate-200'
                          }`}
                        >
                          {rec.brawler.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                <span className="font-mono-tech text-[10px] text-slate-500">
                  Alt+1 / 2 / 3 to lock
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {recommendations.slice(0, 3).map((rec, idx) => (
                  <div
                    key={rec.brawler.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
                      idx === 0
                        ? 'border-amber-400/40 bg-amber-500/5'
                        : 'border-slate-800/80 bg-[#0E1117]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{rec.brawler.name}</span>
                        {rec.isPrime && <PrimeBadge compact />}
                        <CategoryBadge category={rec.brawler.tacticalCategory} />
                        <TierBadge tier={rec.brawler.metaTier} />
                        {rec.badges.map((badge) => (
                          <span
                            key={badge}
                            className="rounded border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-cyan-300"
                          >
                            {badge}
                          </span>
                        ))}
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-400">
                        {rec.reasons.mapFit} {rec.reasons.counter}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSetMyPick(rec.brawler)}
                      className="shrink-0 rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300"
                    >
                      Lock
                    </button>
                  </div>
                ))}
              </div>

              {recommendations.length > 3 && (
                <div className="mt-3 border-t border-slate-800/80 pt-3">
                  <div className="mb-2 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    More Viable Options (#4–#{recommendations.length})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                    {recommendations.slice(3).map((rec, idx) => (
                      <div
                        key={rec.brawler.id}
                        className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-800/80 bg-[#0B0D11] px-2.5 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => openInspector('matrix', rec.brawler.id)}
                          className="min-w-0 flex-1 text-left hover:text-cyan-300"
                          title={`${rec.reasons.mapFit} ${rec.reasons.counter}`}
                        >
                          <div className="flex items-center gap-1 truncate">
                            <span className="font-mono-tech text-[10px] text-slate-500">
                              #{idx + 4}
                            </span>
                            <span className="truncate font-bold text-slate-200">
                              {rec.brawler.name}
                            </span>
                            {rec.isPrime && (
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"
                                title="PRIME"
                              />
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1">
                            <span className="text-[10px] text-slate-500">
                              {rec.brawler.tacticalCategory}
                            </span>
                            <span className="font-mono-tech text-[9px] text-slate-600">
                              • {rec.brawler.metaTier}
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetMyPick(rec.brawler)}
                          className="shrink-0 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 hover:border-cyan-500/40 hover:text-cyan-300"
                        >
                          Lock
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : !allSixPicked ? (
            /* PHASE 2: My Pick Locked — Compact Ally Suggestions (no Top-10 clutter!) */
            <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono-tech text-[10px] font-extrabold text-slate-950">
                    LOCKED
                  </span>
                  <span className="text-base font-extrabold text-white">{myPickBrawler.name}</span>
                  <CategoryBadge category={myPickBrawler.tacticalCategory} />
                </div>
                <span className="font-mono-tech text-[11px] text-slate-400">
                  {alliesRemaining > 0
                    ? `Suggest to ${alliesRemaining} open Ally slot(s)`
                    : 'Allies locked — waiting on Enemy picks'}
                </span>
              </div>

              {alliesRemaining > 0 && (
                <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                  {recommendations.slice(0, 3).map((rec, idx) => (
                    <div
                      key={rec.brawler.id}
                      className="rounded-lg border border-slate-800 bg-[#0E1117] px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-cyan-200">
                          #{idx + 1} {rec.brawler.name}
                        </span>
                        <CategoryBadge category={rec.brawler.tacticalCategory} />
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-400">
                        {rec.reasons.synergy}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* PHASE 3: Draft Complete (6/6) — Match Live Header */
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-400 px-2 py-0.5 font-mono-tech text-[10px] font-extrabold text-slate-950">
                  MATCH LIVE
                </span>
                <span className="text-sm font-extrabold text-white">
                  {myTeamBrawlers.map((b) => b.name).join(' + ')}
                </span>
                <span className="text-xs text-slate-400">vs</span>
                <span className="text-sm font-bold text-rose-300">
                  {enemyBrawlers.map((b) => b.name).join(' + ')}
                </span>
              </div>
              <span className="font-mono-tech text-xs font-extrabold text-emerald-300">
                {compComparison.myWinPct}% Comp Win Edge
              </span>
            </div>
          )}

          {/* Zone 2: Single Unified Tabbed Inspector */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#13161D] p-1.5">
              <div className="flex flex-1 gap-1">
                <button
                  type="button"
                  onClick={() => setInspectorTab('comp')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                    inspectorTab === 'comp'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5 text-cyan-400" />
                  Comp & Targets
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('playbook')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                    inspectorTab === 'playbook'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                  How To Play
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('matrix')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                    inspectorTab === 'matrix'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5 text-amber-400" />
                  111 Matchups
                </button>
              </div>
            </div>

            {inspectorTab === 'comp' && (
              <TeamCompMetrics
                comparison={compComparison}
                myTeam={myTeamBrawlers}
                enemyTeam={enemyBrawlers}
                focusBrawler={targetBrawler}
              />
            )}
            {inspectorTab === 'playbook' && playbook && (
              <PlaybookPanel playbook={playbook} enemies={enemyBrawlers} />
            )}
            {inspectorTab === 'matrix' && targetBrawler && (
              <MatchupOverviewPanel
                brawler={targetBrawler}
                map={currentMap}
                enemies={enemyBrawlers}
              />
            )}
          </div>
        </section>
      </main>
      )}

      <PrimeRosterModal
        isOpen={primeModalOpen}
        primeIds={primeIds}
        onClose={() => setPrimeModalOpen(false)}
        onChangePrime={setPrimeIds}
      />

      <AddMatchModal
        isOpen={addMatchModalOpen}
        primeIds={primeSet}
        onClose={() => setAddMatchModalOpen(false)}
        onAddMatch={handleInsertCustomMatch}
      />
    </div>
  );
}

export default App;
