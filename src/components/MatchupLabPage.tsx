import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownUp,
  ArrowRight,
  Award,
  Crosshair,
  Eye,
  Flame,
  Layers,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  X,
  Zap,
} from 'lucide-react';
import { ACTIVE_BRAWLERS, BRAWLER_BY_ID } from '../data/brawlers';
import { RANKED_MAPS } from '../data/maps';
import { computeMatchup, computeOlympicsMetrics } from '../engine/matchupEngine';
import { Brawler, MatchupResult } from '../types';
import { BrawlerSearchInput } from './BrawlerSearchInput';
import { OlympicsRadarChart } from './OlympicsRadarChart';
import { CategoryBadge, TierBadge } from './PrimeBadge';

const ICONIC_PILLS = [
  'nita',
  'griff',
  'cordelius',
  'melodie',
  'angelo',
  'chester',
  'lou',
  'mandy',
  'juju',
  'colette',
  'mortis',
  'frank',
];

const ALL_CORE_IDS = ACTIVE_BRAWLERS.filter((b) => Boolean(b.coreIdentity)).map((b) => b.id);
const CORE_ID_SET = new Set(ALL_CORE_IDS);
const EMPTY_ID_SET = new Set<string>();

const VERDICT_STYLE: Record<MatchupResult['verdict'], string> = {
  'Hard Counter': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  Favorable: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  Even: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  Unfavorable: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'Hard Threat': 'bg-rose-500/20 text-rose-300 border-rose-500/40',
};

function getVerdict(score: number): MatchupResult['verdict'] {
  if (score >= 35) return 'Hard Counter';
  if (score >= 12) return 'Favorable';
  if (score <= -35) return 'Hard Threat';
  if (score <= -12) return 'Unfavorable';
  return 'Even';
}

function MacroBar({
  label,
  value,
  gradient,
}: {
  label: string;
  value: number;
  gradient: string;
}) {
  const pct = Math.min(100, Math.round((value / 200) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-300">{label}</span>
        <span className="font-mono font-bold text-white">
          {value} <span className="text-slate-500">/ 200</span>
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 180, damping: 22 }}
          className={`h-full rounded-full ${gradient}`}
        />
      </div>
    </div>
  );
}

export function MatchupLabPage() {
  const [selectedId, setSelectedId] = useState<string>('nita');
  const [compareId, setCompareId] = useState<string | null>('griff');
  const [mapId, setMapId] = useState<string>('none');
  const [scoreMode, setScoreMode] = useState<'kit' | 'meta'>('kit');
  const [sortDir, setSortDir] = useState<'best' | 'threats'>('best');
  const [verdictFilter, setVerdictFilter] = useState<'all' | MatchupResult['verdict']>('all');
  const [opponentQuery, setOpponentQuery] = useState<string>('');

  const selectPrimaryBrawler = (id: string) => {
    if (id === compareId) {
      setCompareId(null);
    }
    setSelectedId(id);
  };

  const selectedBrawler: Brawler = BRAWLER_BY_ID[selectedId] ?? ACTIVE_BRAWLERS[0];
  const compareBrawler: Brawler | null =
    compareId && compareId !== selectedBrawler.id ? BRAWLER_BY_ID[compareId] ?? null : null;

  const selectedMap = mapId === 'none' ? undefined : RANKED_MAPS.find((m) => m.id === mapId);
  const olympics = useMemo(() => computeOlympicsMetrics(selectedBrawler), [selectedBrawler]);
  const compareOlympics = useMemo(
    () => (compareBrawler ? computeOlympicsMetrics(compareBrawler) : undefined),
    [compareBrawler]
  );

  const matchups = useMemo(() => {
    return ACTIVE_BRAWLERS.filter((b) => b.id !== selectedBrawler.id)
      .map((opp) => computeMatchup(selectedBrawler, opp, selectedMap))
      .sort((a, b) => {
        const valA = scoreMode === 'kit' ? (a.kitScore ?? a.score) : a.score;
        const valB = scoreMode === 'kit' ? (b.kitScore ?? b.score) : b.score;
        return valB - valA;
      });
  }, [selectedBrawler, selectedMap, scoreMode]);

  const verdictCounts = useMemo(() => {
    const counts: Record<'all' | MatchupResult['verdict'], number> = {
      all: matchups.length,
      'Hard Counter': 0,
      Favorable: 0,
      Even: 0,
      Unfavorable: 0,
      'Hard Threat': 0,
    };
    for (const m of matchups) {
      const s = scoreMode === 'kit' ? (m.kitScore ?? m.score) : m.score;
      counts[getVerdict(s)]++;
    }
    return counts;
  }, [matchups, scoreMode]);

  const filteredMatchups = useMemo(() => {
    const q = opponentQuery.trim().toLowerCase();
    const list = matchups.filter((m) => {
      const s = scoreMode === 'kit' ? (m.kitScore ?? m.score) : m.score;
      if (verdictFilter !== 'all' && getVerdict(s) !== verdictFilter) return false;
      if (q) {
        const role = m.opponent.coreIdentity?.playstyleRole ?? m.opponent.brawlerClass;
        if (!m.opponent.name.toLowerCase().includes(q) && !role.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
    return sortDir === 'threats' ? [...list].reverse() : list;
  }, [matchups, verdictFilter, scoreMode, opponentQuery, sortDir]);

  const topTargets = useMemo(() => matchups.slice(0, 3), [matchups]);
  const topThreats = useMemo(() => [...matchups].reverse().slice(0, 3), [matchups]);

  const ci = selectedBrawler.coreIdentity;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 md:p-6">
      {/* Zone 1: Command Bar */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#131722] to-[#0E1118] p-4 shadow-xl lg:flex-row lg:items-center lg:justify-between"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="text-lg font-black tracking-tight text-white">
              Core Identity &amp; Olympics Matchup Lab
            </h2>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              {ALL_CORE_IDS.length} / {ACTIVE_BRAWLERS.length} Active Identities
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Analyze 0–200 Macro profiles, overlay opponents on the 7-axis Spider Web, and spot lane targets vs. threats instantly.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="w-full sm:w-60">
            <BrawlerSearchInput
              excludedIds={EMPTY_ID_SET}
              primeIds={CORE_ID_SET}
              onSelect={(b) => selectPrimaryBrawler(b.id)}
              placeholder={`Inspect brawler (${selectedBrawler.name})...`}
            />
          </div>
          <select
            aria-label="Filter by Ranked Map"
            value={mapId}
            onChange={(e) => setMapId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-[#0B0D11] px-3 py-2 text-xs font-semibold text-slate-200 focus:border-violet-500 focus:outline-none sm:w-auto"
          >
            <option value="none">Neutral Geometry (No Map)</option>
            {RANKED_MAPS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.mode} · {m.openness})
              </option>
            ))}
          </select>
        </div>
      </motion.div>

      {/* Iconic Quick-Pick Strip */}
      <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-800/80 bg-[#12151C]/75 px-3 py-2.5 sm:flex-wrap">
        <span className="mr-1 shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Quick Focus:
        </span>
        {ICONIC_PILLS.map((id) => {
          const b = BRAWLER_BY_ID[id];
          if (!b) return null;
          const active = b.id === selectedBrawler.id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => selectPrimaryBrawler(id)}
              className={`relative shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                active
                  ? 'text-white'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="quickFocusPill"
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className="absolute inset-0 rounded-lg border border-violet-400/60 bg-violet-500/25"
                />
              )}
              <span className="relative z-10">{b.name}</span>
            </button>
          );
        })}
      </div>

      {/* Zone 2: Core Identity (5 cols) + Spider Web & Who-To-Focus (7 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Core Identity & 0-200 Macro Spectrum */}
        <motion.div
          key={selectedBrawler.id}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-4 rounded-2xl border border-slate-800 bg-[#12151C] p-5 lg:col-span-5"
        >
          <div className="border-b border-slate-800 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-2xl font-black text-white">{selectedBrawler.name}</h3>
              <TierBadge tier={selectedBrawler.metaTier} />
              <CategoryBadge category={selectedBrawler.tacticalCategory} />
            </div>
            {ci && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/15 px-2.5 py-0.5 text-xs font-bold text-violet-200">
                  <Layers className="h-3.5 w-3.5" />
                  {ci.playstyleRole}
                </span>
                <span className="rounded-md border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                  {selectedBrawler.brawlerClass}
                </span>
              </div>
            )}
            <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
              {ci ? ci.identitySummary : selectedBrawler.counterplayRule}
            </p>
          </div>

          {ci ? (
            <>
              {/* 0-200 Macro Spectrum */}
              <div className="space-y-3 rounded-xl border border-slate-800/90 bg-[#0B0D11] p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                    Macro Spectrum (0–200)
                  </span>
                </div>
                <MacroBar
                  label="Aggression (Dive / Pressure)"
                  value={ci.macroSpectrum.aggression}
                  gradient="bg-gradient-to-r from-rose-500 to-orange-400"
                />
                <MacroBar
                  label="Control (Zone / Poke / CC)"
                  value={ci.macroSpectrum.control}
                  gradient="bg-gradient-to-r from-cyan-500 to-blue-400"
                />
                <MacroBar
                  label="Anti-Tank (Shred / Burst)"
                  value={ci.macroSpectrum.antiTank}
                  gradient="bg-gradient-to-r from-amber-500 to-yellow-300"
                />
              </div>

              {/* Mechanical Trait Matrix */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
                    <div className="text-[10px] uppercase text-slate-500">Range</div>
                    <div className="font-mono text-sm font-bold text-white">{ci.rangeTier}/5</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
                    <div className="text-[10px] uppercase text-slate-500">Burst / DPS</div>
                    <div className="font-mono text-sm font-bold text-white">
                      {ci.burstDamage} / {ci.sustainedDps}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
                    <div className="text-[10px] uppercase text-slate-500">Reload</div>
                    <div className="font-mono text-sm font-bold text-white">{ci.reloadTempo}/5</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
                    <div className="text-[10px] uppercase text-slate-500">HP Tier</div>
                    <div className="font-mono text-sm font-bold text-white">{ci.hpTier}/5</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
                    <div className="text-[10px] uppercase text-slate-500">Mobility</div>
                    <div className="text-xs font-bold capitalize text-cyan-300">{ci.mobility}</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
                    <div className="text-[10px] uppercase text-slate-500">Wall-Break</div>
                    <div className="text-xs font-bold capitalize text-amber-300">{ci.wallBreak}</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
                    <div className="text-[10px] uppercase text-slate-500">Hard CC</div>
                    <div className="text-xs font-bold capitalize text-violet-300">{ci.hardCC}</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
                    <div className="text-[10px] uppercase text-slate-500">Anti-Dive</div>
                    <div className="font-mono text-sm font-bold text-emerald-300">
                      {ci.antiDivePeel}/3
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ci.throwOverWalls && (
                    <span className="rounded-full border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                      Thrower
                    </span>
                  )}
                  {ci.pierce && (
                    <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                      Pierce
                    </span>
                  )}
                  {ci.percentHpDamage && (
                    <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                      % HP Dmg
                    </span>
                  )}
                  {ci.petSpawner && (
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      Pet Spawner
                    </span>
                  )}
                  {ci.antiHeal && (
                    <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
                      Anti-Heal
                    </span>
                  )}
                  {ci.bushScout && (
                    <span className="rounded-full border border-lime-500/40 bg-lime-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-lime-300">
                      Bush Scout
                    </span>
                  )}
                  {ci.teamHeal > 0 && (
                    <span className="rounded-full border border-teal-500/40 bg-teal-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-teal-300">
                      Team Heal ({ci.teamHeal}/3)
                    </span>
                  )}
                  {ci.safeMelt >= 2 && (
                    <span className="rounded-full border border-orange-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-orange-300">
                      Safe Melter ({ci.safeMelt}/3)
                    </span>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
              0–200 Macro Spectrum &amp; Trait Matrix are pending for this brawler. The Brawler Olympics Spider Web and 1vALL Matchups remain active using estimated class profiles.
            </div>
          )}
        </motion.div>

        {/* Right: Spider-Web Olympics Radar + Instant Focus Cards */}
        <div className="grid grid-cols-1 gap-5 rounded-2xl border border-slate-800 bg-[#12151C] p-5 md:grid-cols-12 lg:col-span-7">
          {/* Spider-Web Radar */}
          <div className="flex flex-col justify-between md:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                    Brawler Olympics Spider Web
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    7-axis mechanical profile (0–100)
                  </p>
                </div>
              </div>
              {compareBrawler && (
                <button
                  type="button"
                  onClick={() => setCompareId(null)}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                >
                  <X className="h-3 w-3" />
                  Clear vs {compareBrawler.name}
                </button>
              )}
            </div>

            <div className="my-auto py-2">
              <OlympicsRadarChart
                primaryName={selectedBrawler.name}
                primaryMetrics={olympics}
                compareName={compareBrawler?.name}
                compareMetrics={compareOlympics}
              />
            </div>
          </div>

          {/* Who To Focus (Top 3 Targets & Top 3 Threats) */}
          <div className="flex flex-col justify-between space-y-4 border-t border-slate-800 pt-4 md:col-span-5 md:border-l md:border-t-0 md:pl-4 md:pt-0">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  <Target className="h-4 w-4" />
                  Hunt These Targets
                </span>
                <span className="text-[10px] text-slate-500">Click to overlay</span>
              </div>
              {topTargets.map((m) => {
                const s = scoreMode === 'kit' ? (m.kitScore ?? m.score) : m.score;
                const isPinned = compareId === m.opponent.id;
                const scoreColor = s > 0 ? 'text-emerald-400' : s < 0 ? 'text-rose-400' : 'text-slate-300';
                return (
                  <button
                    key={m.opponent.id}
                    type="button"
                    aria-pressed={isPinned}
                    onClick={() => setCompareId(isPinned ? null : m.opponent.id)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-all ${
                      isPinned
                        ? 'border-amber-400/60 bg-amber-500/10'
                        : 'border-slate-800 bg-[#0B0D11] hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">{m.opponent.name}</span>
                        {isPinned && (
                          <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                            On Web
                          </span>
                        )}
                      </div>
                      <span className={`font-mono text-xs font-extrabold ${scoreColor}`}>
                        {s >= 0 ? `+${s}` : s}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                      {m.traitReasons?.[0] ?? m.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-300">
                  <ShieldAlert className="h-4 w-4" />
                  Respect These Threats
                </span>
                <span className="text-[10px] text-slate-500">Click to overlay</span>
              </div>
              {topThreats.map((m) => {
                const s = scoreMode === 'kit' ? (m.kitScore ?? m.score) : m.score;
                const isPinned = compareId === m.opponent.id;
                const scoreColor = s < 0 ? 'text-rose-400' : s > 0 ? 'text-emerald-400' : 'text-slate-300';
                return (
                  <button
                    key={m.opponent.id}
                    type="button"
                    aria-pressed={isPinned}
                    onClick={() => setCompareId(isPinned ? null : m.opponent.id)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-all ${
                      isPinned
                        ? 'border-amber-400/60 bg-amber-500/10'
                        : 'border-slate-800 bg-[#0B0D11] hover:border-rose-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">{m.opponent.name}</span>
                        {isPinned && (
                          <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                            On Web
                          </span>
                        )}
                      </div>
                      <span className={`font-mono text-xs font-extrabold ${scoreColor}`}>
                        {s >= 0 ? `+${s}` : s}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                      {m.traitReasons?.[0] ?? m.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Zone 3: 1 vs ALL Matchup Matrix */}
      <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#12151C] p-5">
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <Swords className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-base font-extrabold text-white">
                {selectedBrawler.name} — 1 vs. ALL Matrix ({filteredMatchups.length})
                {selectedMap && (
                  <span className="ml-2 text-xs font-semibold text-cyan-300">
                    · {selectedMap.name}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400">
                Overlay any opponent on the <span className="font-semibold text-amber-300">Spider Web</span>, or click{' '}
                <span className="font-semibold text-violet-300">Inspect</span> to switch focus.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Opponent Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                aria-label="Filter opponents by name or role"
                value={opponentQuery}
                onChange={(e) => setOpponentQuery(e.target.value)}
                placeholder="Filter opponent..."
                className="w-44 rounded-lg border border-slate-800 bg-[#0B0D11] py-1.5 pl-8 pr-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            {/* Sort Direction */}
            <button
              type="button"
              aria-pressed={sortDir === 'threats'}
              onClick={() => setSortDir((d) => (d === 'best' ? 'threats' : 'best'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0B0D11] px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-700 hover:text-white"
            >
              <ArrowDownUp className="h-3.5 w-3.5 text-cyan-400" />
              {sortDir === 'best' ? 'Best First' : 'Threats First'}
            </button>

            {/* Pure Kit vs Kit + Meta Animated Toggle */}
            <div className="flex rounded-lg border border-slate-800 bg-[#0B0D11] p-0.5">
              <button
                type="button"
                aria-pressed={scoreMode === 'kit'}
                onClick={() => setScoreMode('kit')}
                className={`relative inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-bold ${
                  scoreMode === 'kit' ? 'text-violet-200' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {scoreMode === 'kit' && (
                  <motion.span
                    layoutId="labScoreMode"
                    className="absolute inset-0 rounded-md bg-violet-500/25"
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  />
                )}
                <Shield className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">Pure Kit</span>
              </button>
              <button
                type="button"
                aria-pressed={scoreMode === 'meta'}
                onClick={() => setScoreMode('meta')}
                className={`relative inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-bold ${
                  scoreMode === 'meta' ? 'text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {scoreMode === 'meta' && (
                  <motion.span
                    layoutId="labScoreMode"
                    className="absolute inset-0 rounded-md bg-cyan-500/25"
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  />
                )}
                <Zap className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">Kit + Meta</span>
              </button>
            </div>
          </div>
        </div>

        {/* Verdict Filter Pills with Live Counts */}
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'Hard Counter', 'Favorable', 'Even', 'Unfavorable', 'Hard Threat'] as const).map(
            (v) => {
              const active = verdictFilter === v;
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setVerdictFilter(v)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                      : 'border-slate-800 bg-[#0B0D11] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {v === 'all' ? 'All' : v}{' '}
                  <span className="ml-1 font-mono text-[11px] opacity-75">
                    ({verdictCounts[v]})
                  </span>
                </button>
              );
            }
          )}
        </div>

        {filteredMatchups.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0B0D11]/60 py-10 text-center">
            <p className="text-sm font-semibold text-slate-300">
              No matchups match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setVerdictFilter('all');
                setOpponentQuery('');
              }}
              className="mt-3 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              Show All Matchups
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {filteredMatchups.map((m) => {
              const activeScore = scoreMode === 'kit' ? (m.kitScore ?? m.score) : m.score;
              const verdict = getVerdict(activeScore);
              const isPinned = compareId === m.opponent.id;

              return (
                <article
                  key={m.opponent.id}
                  className={`flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                    isPinned
                      ? 'border-amber-400/70 bg-amber-500/10 shadow-[0_0_16px_rgba(251,191,36,0.12)]'
                      : 'border-slate-800 bg-[#0B0D11] hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        aria-pressed={isPinned}
                        onClick={() => setCompareId(isPinned ? null : m.opponent.id)}
                        className="group text-left focus:outline-none"
                      >
                        <div className="flex items-center gap-1.5">
                          <Crosshair className="h-3.5 w-3.5 text-slate-500 group-hover:text-amber-300" />
                          <span className="font-bold text-white group-hover:text-amber-200">
                            {m.opponent.name}
                          </span>
                          {isPinned && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                              <Eye className="h-2.5 w-2.5" /> On Web
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {m.opponent.coreIdentity?.playstyleRole ?? m.opponent.brawlerClass}
                        </div>
                      </button>

                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-xs font-bold ${VERDICT_STYLE[verdict]}`}
                      >
                        {activeScore >= 0 ? `+${activeScore}` : activeScore} · {verdict}
                      </span>
                    </div>

                    <p className="mt-2 line-clamp-2 text-xs text-slate-300">
                      {m.traitReasons && m.traitReasons.length > 0
                        ? m.traitReasons.slice(0, 2).join(' • ')
                        : m.summary}
                    </p>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 text-[11px]">
                    <span className="font-mono text-slate-500">
                      Kit {m.kitScore !== undefined ? (m.kitScore >= 0 ? `+${m.kitScore}` : m.kitScore) : '—'} · Meta{' '}
                      {m.metaDelta !== undefined ? (m.metaDelta >= 0 ? `+${m.metaDelta}` : m.metaDelta) : '—'}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-pressed={isPinned}
                        onClick={() => setCompareId(isPinned ? null : m.opponent.id)}
                        className="font-semibold text-amber-300 hover:text-amber-200"
                      >
                        {isPinned ? 'Hide Web' : 'On Web'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCompareId(selectedBrawler.id);
                          setSelectedId(m.opponent.id);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-violet-300 hover:text-violet-200"
                      >
                        Inspect <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
