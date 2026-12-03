import React, { useState } from 'react';
import { AlertTriangle, Crosshair, LifeBuoy, MapPin, ShieldAlert, Sparkles, Trophy } from 'lucide-react';
import { Brawler, MatchPlaybook } from '../types';
import { CategoryBadge } from './PrimeBadge';

interface PlaybookPanelProps {
  playbook: MatchPlaybook;
  enemies?: Brawler[];
}

function getMidMatchAdjustment(myBrawler: Brawler, losingTo: Brawler, teamComp: Brawler[]): string {
  const antiDiveAlly = teamComp.find((a) => a.id !== myBrawler.id && (a.tags.includes('anti-dive') || a.tags.includes('anti-tank')));
  const laneSwapNote = antiDiveAlly
    ? `Swap lanes with ${antiDiveAlly.name} (${antiDiveAlly.tacticalCategory}) so they absorb ${losingTo.name}'s pressure.`
    : `Avoid 1v1 duels with ${losingTo.name}—rotate to the opposite lane and play for 2v1 pinches.`;

  if (losingTo.tags.includes('dive') || losingTo.brawlerClass === 'Assassin') {
    return `${laneSwapNote} Hold "${myBrawler.defaultBuild.gadget}" strictly to peel ${losingTo.name}'s engage. ${losingTo.counterplayRule}`;
  }
  if (losingTo.tags.includes('thrower')) {
    return `Stop hugging walls vs ${losingTo.name}. Push up to contest their angle or wait for teammate dive. ${losingTo.counterplayRule}`;
  }
  if (losingTo.tags.includes('sniper')) {
    return `Use cover and strafe unpredictably—never peek ${losingTo.name} at half HP. ${losingTo.counterplayRule}`;
  }
  return `${laneSwapNote} ${losingTo.counterplayRule}`;
}

export const PlaybookPanel: React.FC<PlaybookPanelProps> = ({ playbook, enemies = [] }) => {
  const { targetBrawler, optimalBuild, lanes, winCondition, enemyRules, map, teamComp } = playbook;
  const [losingToId, setLosingToId] = useState<string | null>(null);

  const losingToBrawler = enemies.find((e) => e.id === losingToId) ?? null;

  return (
    <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4 space-y-3.5">
      {/* Playbook Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
            <Crosshair className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
              HOW TO PLAY — {targetBrawler.name}
            </h3>
            <p className="text-[11px] text-slate-400">
              {map.name} ({map.mode})
            </p>
          </div>
        </div>
        <CategoryBadge category={targetBrawler.tacticalCategory} />
      </div>

      {/* 1. Exact Build (Star Power & Gadget only — no Gears clutter) */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-lg border border-amber-500/25 bg-[#0E1117] p-3">
          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            Exact Star Power
          </div>
          <div className="mt-1 text-sm font-extrabold text-white">{optimalBuild.starPower}</div>
          {targetBrawler.defaultBuild.starPowerTip && (
            <p className="mt-1 text-[11px] leading-snug text-slate-400">
              {targetBrawler.defaultBuild.starPowerTip}
            </p>
          )}
        </div>

        <div className="rounded-lg border border-emerald-500/25 bg-[#0E1117] p-3">
          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Exact Gadget
          </div>
          <div className="mt-1 text-sm font-extrabold text-white">{optimalBuild.gadget}</div>
          {targetBrawler.defaultBuild.gadgetTip && (
            <p className="mt-1 text-[11px] leading-snug text-slate-400">
              {targetBrawler.defaultBuild.gadgetTip}
            </p>
          )}
        </div>
      </div>

      {/* 2. Lane Assignments + Win Condition */}
      <div className="rounded-lg border border-slate-800 bg-[#0E1117] p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
            <MapPin className="h-3.5 w-3.5 text-cyan-400" />
            Lane Assignments
          </div>
          <span className="flex items-center gap-1 text-[11px] font-semibold text-cyan-300">
            <Trophy className="h-3 w-3" />
            Win Con
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          {[
            { label: 'LEFT', data: lanes.left },
            { label: 'MID', data: lanes.mid },
            { label: 'RIGHT', data: lanes.right },
          ].map((lane) => {
            const isMine = lane.data.brawler === targetBrawler.name;
            return (
              <div
                key={lane.label}
                className={`rounded-md border p-2 ${
                  isMine
                    ? 'border-amber-400/50 bg-amber-500/10'
                    : 'border-slate-800/90 bg-[#141821]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] font-bold text-cyan-400">
                    {lane.label}
                  </span>
                  {isMine && (
                    <span className="rounded bg-amber-400 px-1 py-0.5 font-mono-tech text-[9px] font-extrabold text-slate-950">
                      YOU
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs font-bold text-white">{lane.data.brawler}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-slate-400">{lane.data.role}</div>
              </div>
            );
          })}
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-200">{winCondition}</p>
        <div className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>{lanes.wallWarning}</span>
        </div>
      </div>

      {/* 3. Losing Against? Dynamic Mid-Match Recovery */}
      {enemies.length > 0 && (
        <div className="rounded-lg border border-rose-500/25 bg-[#0E1117] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
              <LifeBuoy className="h-3.5 w-3.5" />
              Losing Against Someone? (Tap to Adapt)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {enemies.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setLosingToId((prev) => (prev === e.id ? null : e.id))}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    losingToId === e.id
                      ? 'border-rose-400 bg-rose-500/25 text-white'
                      : 'border-slate-700 bg-[#141821] text-slate-300 hover:border-rose-500/40'
                  }`}
                >
                  {e.name}
                </button>
              ))}
            </div>
          </div>

          {losingToBrawler && (
            <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-100">
              <span className="font-bold text-rose-300">Adjustment vs {losingToBrawler.name}: </span>
              {getMidMatchAdjustment(targetBrawler, losingToBrawler, teamComp)}
            </div>
          )}
        </div>
      )}

      {/* 4. Enemy Matchup Rules */}
      <div className="rounded-lg border border-slate-800 bg-[#0E1117] p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
          <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
          Counterplay Rules
        </div>
        <div className="space-y-1.5">
          {enemyRules.map((er, i) => (
            <div
              key={`${er.enemyName}-${i}`}
              className="flex flex-col gap-0.5 rounded-md border border-slate-800/70 bg-[#141821] px-2.5 py-1.5 text-xs sm:flex-row sm:items-center sm:gap-2"
            >
              <span className="shrink-0 font-bold text-rose-300">{er.enemyName}:</span>
              <span className="text-slate-300">{er.rule}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
