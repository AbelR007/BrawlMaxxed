import React, { useMemo, useState } from 'react';
import { BarChart3, Search, ShieldAlert, Sparkles, Swords, Users } from 'lucide-react';
import { computeMatchup, getAllMatchupsForBrawler, getBestSynergyAllies } from '../engine/matchupEngine';
import { Brawler, MatchupResult, RankedMap, TacticalCategory } from '../types';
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

export const MatchupOverviewPanel: React.FC<MatchupOverviewPanelProps> = ({
  brawler,
  map,
  enemies,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'favorable' | 'threats' | TacticalCategory>('all');
  const [search, setSearch] = useState('');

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

  const filteredMatchups = useMemo(() => {
    const normQ = normalize(search);
    return allMatchups.filter((m) => {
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
  }, [allMatchups, filterMode, search]);

  return (
    <div className="rounded-xl border border-slate-800 bg-[#14171F] p-4 shadow-lg">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-cyan-400" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                {brawler.name} — Detailed Build & 111-Brawler Matchup Matrix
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

      {/* Fastest Best Build + Gadget Intel */}
      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        <div className="rounded-lg border border-emerald-500/25 bg-[#0E1117] p-2.5">
          <div className="flex items-center gap-1 font-mono-tech text-[10px] font-bold uppercase text-emerald-400">
            <Sparkles className="h-3 w-3" />
            Best Gadget
          </div>
          <div className="mt-1 text-xs font-bold text-white">{brawler.defaultBuild.gadget}</div>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">
            {brawler.defaultBuild.gadgetTip}
          </p>
        </div>

        <div className="rounded-lg border border-amber-500/25 bg-[#0E1117] p-2.5">
          <div className="font-mono-tech text-[10px] font-bold uppercase text-amber-400">
            Best Star Power
          </div>
          <div className="mt-1 text-xs font-bold text-white">{brawler.defaultBuild.starPower}</div>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">
            {brawler.defaultBuild.starPowerTip}
          </p>
        </div>

        <div className="rounded-lg border border-cyan-500/25 bg-[#0E1117] p-2.5">
          <div className="font-mono-tech text-[10px] font-bold uppercase text-cyan-400">
            Optimal Gears & Role
          </div>
          <div className="mt-1 font-mono-tech text-xs font-bold text-cyan-200">
            {brawler.defaultBuild.gears[0]} + {brawler.defaultBuild.gears[1]}
          </div>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">
            3-Category RPS: Anti-Tank &gt; Aggressive &gt; Control &gt; Anti-Tank
          </p>
        </div>
      </div>

      {/* Live Enemy Matchups (if enemies are picked) */}
      {enemyMatchups.length > 0 && (
        <div className="mt-3 rounded-lg border border-slate-800 bg-[#0E1117] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
            <Swords className="h-3.5 w-3.5" />
            Current Draft Matchup vs Enemy Team
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {enemyMatchups.map((m) => (
              <div key={m.opponent.id} className="rounded-md border border-slate-800 bg-[#141821] p-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white">{m.opponent.name}</span>
                  <span className={`rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${VERDICT_STYLE[m.verdict]}`}>
                    {m.score > 0 ? `+${m.score}` : m.score} {m.verdict}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{m.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Best Ally Synergies */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-[#0E1117] p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
          <Users className="h-3.5 w-3.5" />
          Best Synergy Teammates for {brawler.name} on {map.name}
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

      {/* All-111 Matchup Matrix */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-[#0E1117] p-3">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
            All {allMatchups.length} Brawler Matchups
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter opponent (e.g. mrp)..."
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
          {filteredMatchups.map((m) => (
            <div
              key={m.opponent.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800/80 bg-[#141821] px-2.5 py-1.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-bold text-white">{m.opponent.name}</span>
                <CategoryBadge category={m.opponent.tacticalCategory} />
                <span className="hidden text-[11px] text-slate-400 sm:inline">{m.summary}</span>
              </div>
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${VERDICT_STYLE[m.verdict]}`}
              >
                {m.score > 0 ? `+${m.score}` : m.score} • {m.verdict}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
