import React from 'react';
import { Award, Minus, Plus } from 'lucide-react';
import { MatchOutcome, SetScore } from '../types';

interface QuickStatPadProps {
  kills: number;
  deaths: number;
  damage: number;
  isMvp: boolean;
  onChangeKills: (k: number) => void;
  onChangeDeaths: (d: number) => void;
  onChangeDamage: (dmg: number) => void;
  onToggleMvp: () => void;
  onSubmitSet: (setScore: SetScore, outcome: MatchOutcome) => void;
}

const DAMAGE_PRESETS = [35000, 65000, 95000, 120000];

export const QuickStatPad: React.FC<QuickStatPadProps> = ({
  kills,
  deaths,
  damage,
  isMvp,
  onChangeKills,
  onChangeDeaths,
  onChangeDamage,
  onToggleMvp,
  onSubmitSet,
}) => {
  const kda = (kills / Math.max(1, deaths)).toFixed(2);

  const handleSetClick = (setScore: SetScore) => {
    const isWin = setScore === '2-0' || setScore === '2-1';
    const outcome: MatchOutcome = isWin
      ? isMvp
        ? 'win_mvp'
        : 'win'
      : isMvp
      ? 'loss_mvp'
      : 'loss';
    onSubmitSet(setScore, outcome);
  };

  return (
    <div className="space-y-2.5">
      {/* Sliders: Kills & Deaths */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-bold text-slate-400">KILLS</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeKills(Math.max(0, kills - 1))}
                className="rounded bg-slate-800 p-0.5 text-slate-300 hover:bg-slate-700"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-6 text-center font-mono-tech text-xs font-extrabold text-emerald-300">
                {kills}
              </span>
              <button
                type="button"
                onClick={() => onChangeKills(Math.min(25, kills + 1))}
                className="rounded bg-slate-800 p-0.5 text-slate-300 hover:bg-slate-700"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={20}
            value={Math.min(20, kills)}
            onChange={(e) => onChangeKills(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-emerald-400"
          />
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-bold text-slate-400">DEATHS ({kda} KDA)</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeDeaths(Math.max(0, deaths - 1))}
                className="rounded bg-slate-800 p-0.5 text-slate-300 hover:bg-slate-700"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-6 text-center font-mono-tech text-xs font-extrabold text-rose-300">
                {deaths}
              </span>
              <button
                type="button"
                onClick={() => onChangeDeaths(Math.min(20, deaths + 1))}
                className="rounded bg-slate-800 p-0.5 text-slate-300 hover:bg-slate-700"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={15}
            value={Math.min(15, deaths)}
            onChange={(e) => onChangeDeaths(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-rose-400"
          />
        </div>
      </div>

      {/* Damage Slider + Quick Pills */}
      <div className="rounded-lg border border-slate-800 bg-[#0B0D11] p-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px]">
          <span className="font-bold text-slate-400">
            DAMAGE:{' '}
            <span className="font-mono-tech text-cyan-300">
              {damage > 0 ? `${Math.round(damage / 1000)}k` : 'Skip'}
            </span>
          </span>
          <div className="flex gap-1">
            {DAMAGE_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onChangeDamage(p)}
                className={`rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                  damage === p
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {p / 1000}k
              </button>
            ))}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={150000}
          step={5000}
          value={damage}
          onChange={(e) => onChangeDamage(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer accent-cyan-400"
        />
      </div>

      {/* MVP Toggle + 1-Click Ranked Set Score (2-0 / 2-1 / 1-2 / 0-2) */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleMvp}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
            isMvp
              ? 'border-amber-400 bg-amber-400 text-slate-950'
              : 'border-slate-700 bg-[#0B0D11] text-slate-400 hover:text-amber-300'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          MVP
        </button>

        <button
          type="button"
          onClick={() => handleSetClick('2-0')}
          className="flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-1.5 font-mono-tech text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25"
        >
          2-0 WIN
        </button>
        <button
          type="button"
          onClick={() => handleSetClick('2-1')}
          className="flex-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 py-1.5 font-mono-tech text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25"
        >
          2-1 WIN
        </button>
        <button
          type="button"
          onClick={() => handleSetClick('1-2')}
          className="flex-1 rounded-lg border border-amber-500/40 bg-amber-500/15 py-1.5 font-mono-tech text-xs font-extrabold text-amber-200 hover:bg-amber-500/25"
        >
          1-2 LOSS
        </button>
        <button
          type="button"
          onClick={() => handleSetClick('0-2')}
          className="flex-1 rounded-lg border border-rose-500/40 bg-rose-500/15 py-1.5 font-mono-tech text-xs font-extrabold text-rose-200 hover:bg-rose-500/25"
        >
          0-2 LOSS
        </button>
      </div>
    </div>
  );
};
