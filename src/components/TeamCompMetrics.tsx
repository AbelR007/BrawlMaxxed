import React from 'react';
import { Crosshair, ShieldAlert, TrendingUp } from 'lucide-react';
import { TeamCompComparison } from '../engine/matchupEngine';
import { Brawler } from '../types';

interface TeamCompMetricsProps {
  comparison: TeamCompComparison;
  myTeam: Brawler[];
  enemyTeam: Brawler[];
  focusBrawler: Brawler | null;
}

export const TeamCompMetrics: React.FC<TeamCompMetricsProps> = ({
  comparison,
  myTeam,
  enemyTeam,
  focusBrawler,
}) => {
  if (myTeam.length === 0 && enemyTeam.length === 0) return null;

  const myFavored = comparison.advantageDelta >= 0;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#14171F] p-4 shadow-lg">
      {/* Header + Win Prob */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-cyan-400" />
          <span className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Team Comp Metrics & Win Edge
          </span>
        </div>
        <span
          className={`rounded border px-2 py-0.5 font-mono-tech text-[11px] font-bold ${
            comparison.advantageDelta >= 5
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
              : comparison.advantageDelta <= -5
              ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
              : 'border-slate-700 bg-slate-800 text-slate-300'
          }`}
        >
          {comparison.advantageDelta > 0
            ? `+${comparison.advantageDelta} RATING EDGE`
            : comparison.advantageDelta < 0
            ? `${comparison.advantageDelta} RATING DEFICIT`
            : 'EVEN RATING'}
        </span>
      </div>

      {/* Win Probability Bar */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-[#0D1016] p-3">
        <div className="mb-1.5 flex items-baseline justify-between">
          <div>
            <span className="font-mono-tech text-xs font-bold text-cyan-300">MY TEAM </span>
            <span className="font-mono-tech text-lg font-extrabold text-white">
              {comparison.myWinPct}%
            </span>
            <span className="ml-1.5 font-mono-tech text-[11px] text-slate-400">
              (Avg {comparison.myAvgRating}/100)
            </span>
          </div>
          <div className="text-right">
            <span className="mr-1.5 font-mono-tech text-[11px] text-slate-400">
              (Avg {comparison.enemyAvgRating}/100)
            </span>
            <span className="font-mono-tech text-lg font-extrabold text-white">
              {comparison.enemyWinPct}%
            </span>
            <span className="font-mono-tech text-xs font-bold text-rose-300"> ENEMY</span>
          </div>
        </div>

        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
            style={{ width: `${comparison.myWinPct}%` }}
          />
          <div
            className="bg-gradient-to-r from-rose-500 to-orange-500 transition-all duration-300"
            style={{ width: `${comparison.enemyWinPct}%` }}
          />
        </div>
        <p className={`mt-2 text-xs font-semibold ${myFavored ? 'text-emerald-300' : 'text-amber-300'}`}>
          {comparison.verdict}
        </p>
      </div>

      {/* 4 Quantified Sub-Metrics */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {comparison.metrics.map((m) => {
          const edge = m.myScore - m.enemyScore;
          return (
            <div key={m.label} className="rounded-lg border border-slate-800 bg-[#0D1016] p-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {m.label}
              </div>
              <div className="mt-1 flex items-baseline justify-between font-mono-tech">
                <span className="text-sm font-extrabold text-cyan-300">{m.myScore}</span>
                <span
                  className={`text-[10px] font-bold ${
                    edge > 0 ? 'text-emerald-400' : edge < 0 ? 'text-rose-400' : 'text-slate-500'
                  }`}
                >
                  {edge > 0 ? `+${edge}` : edge}
                </span>
                <span className="text-sm font-extrabold text-rose-300">{m.enemyScore}</span>
              </div>
              <div className="mt-1.5 flex h-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="bg-cyan-400"
                  style={{ width: `${Math.round((m.myScore / Math.max(1, m.myScore + m.enemyScore)) * 100)}%` }}
                />
                <div className="flex-1 bg-rose-500/80" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Target Priority (Hard Counters) & Play Safe Against (Threats) */}
      {enemyTeam.length > 0 && focusBrawler && (
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {/* Targets */}
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              <Crosshair className="h-3.5 w-3.5" />
              Target First ({focusBrawler.name} Hard Counters)
            </div>
            {comparison.targets.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                No hard-counter lane among current enemies—play standard spacing.
              </p>
            ) : (
              <div className="space-y-1.5">
                {comparison.targets.map((t) => (
                  <div key={t.enemy.id} className="rounded bg-[#0D1016] px-2.5 py-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-200">{t.enemy.name}</span>
                      <span className="font-mono-tech text-[10px] font-bold text-emerald-400">
                        +{t.score} {t.verdict}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{t.actionTip}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Play Safe Against */}
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Play Safe Against ({focusBrawler.name} Threats)
            </div>
            {comparison.threats.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                No major hard threats among current enemies—press your lane advantage.
              </p>
            ) : (
              <div className="space-y-1.5">
                {comparison.threats.map((t) => (
                  <div key={t.enemy.id} className="rounded bg-[#0D1016] px-2.5 py-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-rose-200">{t.enemy.name}</span>
                      <span className="font-mono-tech text-[10px] font-bold text-rose-400">
                        {t.score} {t.verdict}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{t.actionTip}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
