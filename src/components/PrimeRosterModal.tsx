import React, { useMemo, useState } from 'react';
import { Check, Download, RotateCcw, Search, Upload, X } from 'lucide-react';
import { ALL_BRAWLERS, DEFAULT_PRIME_ROSTER } from '../data/brawlers';
import { BrawlerClass } from '../types';
import { ClassBadge, PrimeBadge, TierBadge } from './PrimeBadge';

const CLASSES: ('All' | BrawlerClass)[] = [
  'All',
  'Damage Dealer',
  'Assassin',
  'Controller',
  'Marksman',
  'Tank',
  'Artillery',
  'Support',
];

interface PrimeRosterModalProps {
  isOpen: boolean;
  primeIds: string[];
  onClose: () => void;
  onChangePrime: (nextIds: string[]) => void;
}

export const PrimeRosterModal: React.FC<PrimeRosterModalProps> = ({
  isOpen,
  primeIds,
  onClose,
  onChangePrime,
}) => {
  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState<'All' | BrawlerClass>('All');
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');

  const primeSet = useMemo(() => new Set(primeIds), [primeIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_BRAWLERS.filter((b) => {
      if (selectedClass !== 'All' && b.brawlerClass !== selectedClass) return false;
      if (q && !b.name.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => {
      const ap = primeSet.has(a.id) ? 1 : 0;
      const bp = primeSet.has(b.id) ? 1 : 0;
      if (ap !== bp) return bp - ap;
      return b.metaScore - a.metaScore;
    });
  }, [search, selectedClass, primeSet]);

  if (!isOpen) return null;

  const toggleBrawler = (id: string) => {
    if (primeSet.has(id)) {
      onChangePrime(primeIds.filter((x) => x !== id));
    } else {
      onChangePrime([...primeIds, id]);
    }
  };

  const handleExport = () => {
    const payload = JSON.stringify({ primeRoster: primeIds, season: 'Nov 2026 Brawl Vice' }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'brawl-draft-pro-prime-roster.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    try {
      const parsed = JSON.parse(importText);
      const list: unknown = Array.isArray(parsed) ? parsed : parsed?.primeRoster;
      if (!Array.isArray(list)) {
        setImportError('JSON must be an array of brawler IDs or { "primeRoster": [...] }');
        return;
      }
      const validIds = new Set(ALL_BRAWLERS.map((b) => b.id));
      const cleaned = list.filter((x): x is string => typeof x === 'string' && validIds.has(x));
      if (cleaned.length === 0) {
        setImportError('No valid brawler IDs found.');
        return;
      }
      onChangePrime(Array.from(new Set(cleaned)));
      setImportError('');
      setImportOpen(false);
      setImportText('');
    } catch {
      setImportError('Invalid JSON format.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#13161D] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <PrimeBadge />
            <div>
              <h2 className="text-base font-bold text-white">Edit My PRIME Team Roster</h2>
              <p className="text-xs text-slate-400">
                {primeIds.length} brawlers active • Recommendation #1 is ALWAYS selected from your PRIME Team.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => setImportOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </button>
            <button
              type="button"
              onClick={() => onChangePrime(DEFAULT_PRIME_ROSTER)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Optional Import Panel */}
        {importOpen && (
          <div className="border-b border-slate-800 bg-[#0F1115] px-5 py-3">
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={3}
              placeholder='Paste JSON, e.g. ["griff", "chester", "melodie", "angelo"]'
              className="w-full rounded-lg border border-slate-700 bg-[#141821] p-2 font-mono-tech text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            />
            {importError && <p className="mt-1 text-xs text-rose-400">{importError}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-md px-3 py-1 text-xs text-slate-400 hover:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImport}
                className="rounded-md bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Apply Import
              </button>
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-[#101319] px-5 py-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all 111 brawlers + Dec 2026 preview..."
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B0D11] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {CLASSES.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setSelectedClass(cls)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                  selectedClass === cls
                    ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40'
                    : 'bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>

        {/* Grid */}
        <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto p-4 sm:grid-cols-3 md:grid-cols-4">
          {filtered.map((b) => {
            const active = primeSet.has(b.id);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => toggleBrawler(b.id)}
                className={`flex flex-col justify-between rounded-lg border p-2.5 text-left transition-all ${
                  active
                    ? 'border-amber-400/50 bg-gradient-to-br from-amber-500/12 to-cyan-500/8 shadow-sm'
                    : 'border-slate-800 bg-[#161A23] hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-xs font-bold text-slate-100">{b.name}</span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      active
                        ? 'border-amber-400 bg-amber-400 text-slate-950'
                        : 'border-slate-600 bg-slate-900'
                    }`}
                  >
                    {active && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  <ClassBadge brawlerClass={b.brawlerClass} />
                  <TierBadge tier={b.metaTier} />
                  {b.upcoming && (
                    <span className="rounded border border-fuchsia-500/40 bg-fuchsia-500/15 px-1 py-0.5 text-[9px] font-bold text-fuchsia-300">
                      DEC 26
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-[#101319] px-5 py-3">
          <span className="text-xs text-slate-400">
            Saved automatically to browser localStorage.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
