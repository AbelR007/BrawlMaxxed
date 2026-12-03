import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Crosshair,
  Search,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import {
  computeMatchup,
  getAllMatchupsForBrawler,
  getBestSynergyAllies,
} from '../engine/matchupEngine';
import { Brawler, GameMode, MatchupResult, RankedMap, TacticalCategory } from '../types';
import { CategoryBadge, ClassBadge, TierBadge } from './PrimeBadge';

interface MatchupOverviewPanelProps {
  brawler: Brawler;
  map: RankedMap;
  enemies: Brawler[];
}

function normalize(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const VERDICT_STYLE: Record<MatchupResult['verdict'], string> = {
  'Hard Counter': 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  Favorable: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300',
  Even: 'border-slate-600 bg-slate-800/70 text-slate-300',
  Unfavorable: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  'Hard Threat': 'border-rose-400/40 bg-rose-500/15 text-rose-300',
};

const MODES: GameMode[] = ['Heist', 'Knockout', 'Brawl Ball', 'Bounty', 'Gem Grab', 'Hot Zone'];

export const MatchupOverviewPanel: React.FC<MatchupOverviewPanelProps> = ({
  brawler,
  map,
  enemies,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'favorable' | 'threats' | TacticalCategory>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const allMatchups = useMemo(() => getAllMatchupsForBrawler(brawler, map), [brawler, map]);
  const bestAllies = useMemo(() => getBestSynergyAllies(brawler, map), [brawler, map]);

  const enemyMatchups = useMemo(
    () => enemies.map((e) => computeMatchup(brawler, e, map)),
    [brawler, enemies, map]
  );

  const counts = useMemo(() => {
    const favorable = allMatchups.filter((m) => m.score >= 12).length;
    const threats = allMatchups.filter((m) => m.score <= -12).length;
    const even = allMatchups.length - favorable - threats;
    return { favorable, even, threats };
  }, [allMatchups]);

  // 3-Category Average Matchup Breakdown
  const categoryBreakdown = useMemo(() => {
    const cats: TacticalCategory[] = ['Anti-Tank', 'Aggressive', 'Control'];
    return cats.map((cat) => {
      const subset = allMatchups.filter((m) => m.opponent.tacticalCategory === cat);
      const avg =
        subset.length > 0
          ? Math.round(subset.reduce((acc, m) => acc + m.score, 0) / subset.length)
          : 0;
      const wins = subset.filter((m) => m.score >= 12).length;
      return { category: cat, avg, wins, total: subset.length };
    });
  }, [allMatchups]);

  const top3Crush = useMemo(() => allMatchups.slice(0, 3), [allMatchups]);
  const top3Threats = useMemo(() => [...allMatchups].reverse().slice(0, 3), [allMatchups]);

  const filteredMatchups = useMemo(() => {
    const normQ = normalize(search);
    const list = allMatchups.filter((m) => {
      if (filterMode === 'favorable' && m.score < 12) return false;
      if (filterMode === 'threats' && m.score > -12) return false;
      if (
        (filterMode === 'Anti-Tank' || filterMode === 'Aggressive' || filterMode === 'Control') &&
        m.opponent.tacticalCategory !== filterMode
      ) {
        return false;
      }
      if (normQ && !normalize(m.opponent.name).includes(normQ)) return false;
      return true;
    });
    if (!normQ) return list;
    return [...list].sort((a, b) => {
      const aNorm = normalize(a.opponent.name);
      const bNorm = normalize(b.opponent.name);
      const aExact = aNorm === normQ ? 1 : 0;
      const bExact = bNorm === normQ ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      const aStarts = aNorm.startsWith(normQ) ? 1 : 0;
      const bStarts = bNorm.startsWith(normQ) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      if (aStarts && bStarts && aNorm.length !== bNorm.length) {
        return aNorm.length - bNorm.length;
      }
      return b.score - a.score;
    });
  }, [allMatchups, filterMode, search]);

  return (
    <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4 space-y-3.5">
      {/* Matchup Lab Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-cyan-400" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                {brawler.name} — Matchup Lab
              </h3>
              <CategoryBadge category={brawler.tacticalCategory} />
              <ClassBadge brawlerClass={brawler.brawlerClass} />
              <TierBadge tier={brawler.metaTier} />
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {brawler.metaNote ?? `Power 11 Ranked profile on ${map.name} (${map.mode})`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 font-mono-tech text-[11px]">
          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
            {counts.favorable} WIN
          </span>
          <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-300">
            {counts.even} EVEN
          </span>
          <span className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-rose-300">
            {counts.threats} THREAT
          </span>
        </div>
      </div>

      {/* Mode Affinity Strip + Build */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-[#0E1117] p-3">
          <div className="mb-2 flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase text-amber-300">
            <Sparkles className="h-3 w-3" />
            Exact Star Power & Gadget
          </div>
          <div className="space-y-1 text-xs">
            <div>
              <span className="text-slate-400">SP: </span>
              <span className="font-bold text-amber-200">{brawler.defaultBuild.starPower}</span>
            </div>
            <div>
              <span className="text-slate-400">Gadget: </span>
              <span className="font-bold text-emerald-300">{brawler.defaultBuild.gadget}</span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0E1117] p-3">
          <div className="mb-2 font-mono-tech text-[10px] font-bold uppercase text-cyan-300">
            Mode Affinity ({brawler.name})
          </div>
          <div className="grid grid-cols-3 gap-1.5 font-mono-tech text-[10px]">
            {MODES.map((m) => {
              const val = brawler.modeAffinity[m];
              const isCurrent = m === map.mode;
              return (
                <div
                  key={m}
                  className={`flex items-center justify-between rounded px-1.5 py-1 ${
                    isCurrent
                      ? 'border border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                      : 'bg-[#141821] text-slate-400'
                  }`}
                >
                  <span className="truncate">{m === 'Brawl Ball' ? 'BB' : m === 'Hot Zone' ? 'HZ' : m === 'Gem Grab' ? 'GG' : m === 'Knockout' ? 'KO' : m}</span>
                  <span className="font-bold">{val}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3-Category Macro Matchup Breakdown */}
      <div className="grid gap-2 sm:grid-cols-3">
        {categoryBreakdown.map((cb) => (
          <div key={cb.category} className="rounded-lg border border-slate-800 bg-[#0E1117] p-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-slate-300">vs {cb.category}</span>
              <span
                className={`font-mono-tech font-extrabold ${
                  cb.avg >= 8 ? 'text-emerald-300' : cb.avg <= -8 ? 'text-rose-300' : 'text-slate-300'
                }`}
              >
                {cb.avg > 0 ? `+${cb.avg}` : cb.avg} avg
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
              <span>
                {cb.wins}/{cb.total} favorable
              </span>
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full ${cb.avg >= 0 ? 'bg-emerald-400' : 'bg-rose-400'}`}
                  style={{ width: `${Math.round((cb.wins / Math.max(1, cb.total)) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Top 3 You Crush vs Top 3 Biggest Threats */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
            <Crosshair className="h-3.5 w-3.5" />
            Top 3 You Hard-Counter
          </div>
          <div className="space-y-1">
            {top3Crush.map((m) => (
              <div key={m.opponent.id} className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">{m.opponent.name}</span>
                <span className="font-mono-tech text-[11px] font-bold text-emerald-300">
                  +{m.score}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Top 3 Biggest Threats
          </div>
          <div className="space-y-1">
            {top3Threats.map((m) => (
              <div key={m.opponent.id} className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">{m.opponent.name}</span>
                <span className="font-mono-tech text-[11px] font-bold text-rose-300">
                  {m.score}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Enemy Matchups (if enemies are picked) */}
      {enemyMatchups.length > 0 && (
        <div className="rounded-lg border border-slate-800 bg-[#0E1117] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
            <Swords className="h-3.5 w-3.5" />
            Current Draft Matchup vs Enemy Team
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {enemyMatchups.map((m) => (
              <div key={m.opponent.id} className="rounded-md border border-slate-800 bg-[#141821] p-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white">{m.opponent.name}</span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${VERDICT_STYLE[m.verdict]}`}
                  >
                    {m.score > 0 ? `+${m.score}` : m.score}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{m.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Best Ally Synergies */}
      <div className="rounded-lg border border-slate-800 bg-[#0E1117] p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
          <Users className="h-3.5 w-3.5" />
          Best Synergy Teammates on {map.name}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {bestAllies.map((ally) => (
            <span
              key={ally.id}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#141821] px-2 py-1 text-xs font-semibold text-slate-200"
            >
              {ally.name}
              <CategoryBadge category={ally.tacticalCategory} />
            </span>
          ))}
        </div>
      </div>

      {/* Interactive 110-Opponent Matrix (click any row for Counterplay Rule) */}
      <div className="rounded-lg border border-slate-800 bg-[#0E1117] p-3">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
            All {allMatchups.length} Matchups (Click row for counterplay)
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter opponent (e.g. bo, mrp)..."
              className="w-full rounded-md border border-slate-700 bg-[#141821] py-1 pl-7 pr-2 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mb-2.5 flex flex-wrap gap-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'favorable', label: 'Favorable' },
              { id: 'threats', label: 'Threats' },
              { id: 'Anti-Tank', label: 'Anti-Tank' },
              { id: 'Aggressive', label: 'Aggressive' },
              { id: 'Control', label: 'Control' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                filterMode === tab.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
          {filteredMatchups.map((m) => {
            const isExpanded = expandedId === m.opponent.id;
            return (
              <div
                key={m.opponent.id}
                className="rounded-md border border-slate-800/80 bg-[#141821] text-xs"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : m.opponent.id)}
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left hover:bg-slate-800/40"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ChevronDown
                      className={`h-3 w-3 shrink-0 text-slate-500 transition-transform ${
                        isExpanded ? 'rotate-180 text-cyan-400' : ''
                      }`}
                    />
                    <span className="font-bold text-white">{m.opponent.name}</span>
                    <CategoryBadge category={m.opponent.tacticalCategory} />
                    <span className="hidden truncate text-[11px] text-slate-400 sm:inline">
                      {m.summary}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${VERDICT_STYLE[m.verdict]}`}
                  >
                    {m.score > 0 ? `+${m.score}` : m.score} • {m.verdict}
                  </span>
                </button>
                {isExpanded && (
                  <div className="border-t border-slate-800/80 bg-[#0E1117] px-3 py-2 text-[11px] text-slate-300">
                    <span className="font-bold text-amber-300">Counterplay Tip: </span>
                    {m.opponent.counterplayRule}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
