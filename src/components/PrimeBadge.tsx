import React from 'react';
import { BrawlerClass, MetaTier, TacticalCategory } from '../types';

export const PrimeBadge: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <span
    className={`inline-flex items-center gap-1 rounded border border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-yellow-400/15 to-cyan-400/20 font-mono-tech font-bold tracking-wider text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.12)] ${
      compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
    }`}
  >
    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
    PRIME
  </span>
);

const CLASS_STYLES: Record<BrawlerClass, string> = {
  'Damage Dealer': 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  Assassin: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
  Controller: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  Marksman: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  Tank: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  Artillery: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
  Support: 'border-lime-500/30 bg-lime-500/10 text-lime-300',
};

export const ClassBadge: React.FC<{ brawlerClass: BrawlerClass }> = ({ brawlerClass }) => (
  <span
    className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${CLASS_STYLES[brawlerClass]}`}
  >
    {brawlerClass}
  </span>
);

const TIER_STYLES: Record<MetaTier, string> = {
  'S+': 'bg-amber-400/20 text-amber-300 border-amber-400/40',
  S: 'bg-cyan-400/15 text-cyan-300 border-cyan-400/35',
  A: 'bg-slate-700/60 text-slate-200 border-slate-600',
  B: 'bg-slate-800/70 text-slate-400 border-slate-700',
  C: 'bg-slate-900 text-slate-500 border-slate-800',
};

export const TierBadge: React.FC<{ tier: MetaTier }> = ({ tier }) => (
  <span
    className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${TIER_STYLES[tier]}`}
  >
    {tier}
  </span>
);

const CATEGORY_STYLES: Record<TacticalCategory, string> = {
  'Anti-Tank': 'border-rose-400/40 bg-rose-500/15 text-rose-200',
  Aggressive: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  Control: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
};

export const CategoryBadge: React.FC<{ category: TacticalCategory }> = ({ category }) => (
  <span
    className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-wide ${CATEGORY_STYLES[category]}`}
  >
    {category}
  </span>
);
