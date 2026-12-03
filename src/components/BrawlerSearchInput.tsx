import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { ACTIVE_BRAWLERS, ALL_BRAWLERS } from '../data/brawlers';
import { Brawler } from '../types';
import { CategoryBadge, PrimeBadge, TierBadge } from './PrimeBadge';

function normalizeSearch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

interface BrawlerSearchInputProps {
  placeholder?: string;
  excludedIds: Set<string>;
  primeIds: Set<string>;
  includeUpcoming?: boolean;
  autoFocus?: boolean;
  keepOpenOnSelect?: boolean;
  inputRefCallback?: (el: HTMLInputElement | null) => void;
  onSelect: (brawler: Brawler) => void;
  onCancel?: () => void;
}

export const BrawlerSearchInput: React.FC<BrawlerSearchInputProps> = ({
  placeholder = 'Tab & type (e.g. mrp, ang)...',
  excludedIds,
  primeIds,
  includeUpcoming = false,
  autoFocus = false,
  keepOpenOnSelect = false,
  inputRefCallback,
  onSelect,
  onCancel,
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  const results = useMemo(() => {
    const pool = includeUpcoming ? ALL_BRAWLERS : ACTIVE_BRAWLERS;
    const rawQ = query.trim().toLowerCase();
    const normQ = normalizeSearch(query);
    const available = pool.filter((b) => !excludedIds.has(b.id));

    if (!normQ && !rawQ) {
      return [...available]
        .sort((a, b) => {
          const ap = primeIds.has(a.id) ? 1 : 0;
          const bp = primeIds.has(b.id) ? 1 : 0;
          if (ap !== bp) return bp - ap;
          return b.metaScore - a.metaScore;
        })
        .slice(0, 10);
    }

    return available
      .filter((b) => {
        const normName = normalizeSearch(b.name);
        return (
          normName.includes(normQ) ||
          b.name.toLowerCase().includes(rawQ) ||
          b.brawlerClass.toLowerCase().includes(rawQ) ||
          b.tacticalCategory.toLowerCase().includes(rawQ)
        );
      })
      .sort((a, b) => {
        const aNorm = normalizeSearch(a.name);
        const bNorm = normalizeSearch(b.name);
        // 1. Exact name match always wins (e.g. "bo" -> Bo #1 above Bolt/Bonnie)
        const aExact = aNorm === normQ ? 1 : 0;
        const bExact = bNorm === normQ ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;

        // 2. Prefix match before mid-word substring
        const aStarts = aNorm.startsWith(normQ) ? 1 : 0;
        const bStarts = bNorm.startsWith(normQ) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;

        // 3. Shorter prefix matches first when both start with query (Bo before Bolt/Bonnie)
        if (aStarts && bStarts && aNorm.length !== bNorm.length) {
          return aNorm.length - bNorm.length;
        }

        const ap = primeIds.has(a.id) ? 1 : 0;
        const bp = primeIds.has(b.id) ? 1 : 0;
        if (ap !== bp) return bp - ap;
        return b.metaScore - a.metaScore;
      })
      .slice(0, 12);
  }, [query, excludedIds, primeIds, includeUpcoming]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const selectItem = (b: Brawler) => {
    onSelect(b);
    setQuery('');
    if (!keepOpenOnSelect) {
      setOpen(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(0, results.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && open && results[activeIndex]) {
      e.preventDefault();
      selectItem(results[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
      onCancel?.();
    }
  };

  return (
    <div className="relative w-full">
      <div
        className={`flex items-center gap-2 rounded-lg border bg-[#0B0D11] px-2.5 py-2 transition-colors ${
          open ? 'border-cyan-400 ring-1 ring-cyan-400/30' : 'border-slate-700/80 hover:border-slate-600'
        }`}
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
        <input
          ref={(el) => {
            inputRef.current = el;
            inputRefCallback?.(el);
          }}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full bg-transparent text-xs font-medium text-slate-100 placeholder-slate-500 focus:outline-none"
        />
        {(query || onCancel) && (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery('');
              setOpen(false);
              onCancel?.();
            }}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            title="Clear (Esc)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-700/90 bg-[#14171F] p-1 shadow-2xl">
          {results.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-500">No matching brawlers</div>
          ) : (
            results.map((b, idx) => {
              const isPrime = primeIds.has(b.id);
              const isActive = idx === activeIndex;
              return (
                <button
                  key={b.id}
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectItem(b);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                    isActive ? 'bg-cyan-500/20 text-white' : 'text-slate-200 hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold">{b.name}</span>
                    {isPrime && <PrimeBadge compact />}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <CategoryBadge category={b.tacticalCategory} />
                    <TierBadge tier={b.metaTier} />
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
