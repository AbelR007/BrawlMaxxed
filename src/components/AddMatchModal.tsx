import React, { useMemo, useState } from 'react';
import { PlusCircle, X } from 'lucide-react';
import { BRAWLER_BY_ID } from '../data/brawlers';
import { RANKED_MAPS } from '../data/maps';
import { Brawler, LoggedMatch, MatchOutcome, PickOrder, SetScore } from '../types';
import { BrawlerSearchInput } from './BrawlerSearchInput';
import { QuickStatPad } from './QuickStatPad';

interface AddMatchModalProps {
  isOpen: boolean;
  primeIds: Set<string>;
  onClose: () => void;
  onAddMatch: (match: LoggedMatch) => void;
}

export const AddMatchModal: React.FC<AddMatchModalProps> = ({
  isOpen,
  primeIds,
  onClose,
  onAddMatch,
}) => {
  const [mapId, setMapId] = useState(RANKED_MAPS[0].id);
  const [pickOrder, setPickOrder] = useState<PickOrder>('1st');
  const [myBrawler, setMyBrawler] = useState<Brawler | null>(null);
  const [allies, setAllies] = useState<string[]>([]);
  const [enemies, setEnemies] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const [kills, setKills] = useState(5);
  const [deaths, setDeaths] = useState(2);
  const [damage, setDamage] = useState(65000);
  const [isMvp, setIsMvp] = useState(false);

  const excluded = useMemo(() => {
    const s = new Set<string>([...allies, ...enemies]);
    if (myBrawler) s.add(myBrawler.id);
    return s;
  }, [myBrawler, allies, enemies]);

  if (!isOpen) return null;

  const handleSubmitSet = (setScore: SetScore, outcome: MatchOutcome) => {
    if (!myBrawler) return;
    const match: LoggedMatch = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      mapId,
      pickOrder,
      myBrawlerId: myBrawler.id,
      allies,
      enemies,
      outcome,
      setScore,
      kills,
      deaths,
      ...(damage > 0 ? { damage } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };
    onAddMatch(match);
    setMyBrawler(null);
    setAllies([]);
    setEnemies([]);
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#12151C] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
                Add Past / Old Ranked Match
              </h2>
              <p className="text-xs text-slate-400">
                Zero-typing sliders + Best-of-3 set score. Saves directly to SQLite.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto p-5">
          {/* Map + Pick Order */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase text-slate-400">
                Map
              </label>
              <select
                value={mapId}
                onChange={(e) => setMapId(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B0D11] px-2.5 py-2 text-xs font-semibold text-white"
              >
                {RANKED_MAPS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.mode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase text-slate-400">
                Pick Slot
              </label>
              <select
                value={pickOrder}
                onChange={(e) => setPickOrder(e.target.value as PickOrder)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B0D11] px-2.5 py-2 text-xs font-semibold text-white"
              >
                <option value="1st">1st Pick</option>
                <option value="2nd/3rd">2nd/3rd Pick</option>
                <option value="4th/5th">4th/5th Pick</option>
                <option value="6th">6th Last Pick</option>
              </select>
            </div>
          </div>

          {/* My Brawler (Required) */}
          <div>
            <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase text-amber-300">
              My Brawler (Required)
            </label>
            {myBrawler ? (
              <div className="flex items-center justify-between rounded-lg border border-amber-400/50 bg-amber-500/10 px-3 py-2 text-xs font-bold text-white">
                <span>{myBrawler.name}</span>
                <button type="button" onClick={() => setMyBrawler(null)} className="text-slate-400 hover:text-white">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <BrawlerSearchInput
                placeholder="Type your brawler (e.g. ang, mrp)..."
                excludedIds={excluded}
                primeIds={primeIds}
                onSelect={(b) => setMyBrawler(b)}
              />
            )}
          </div>

          {/* Allies & Enemies (Optional) */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase text-cyan-300">
                Allies ({allies.length}/2 Optional)
              </label>
              {allies.length < 2 && (
                <BrawlerSearchInput
                  placeholder="+ Add ally..."
                  excludedIds={excluded}
                  primeIds={primeIds}
                  keepOpenOnSelect
                  onSelect={(b) => setAllies((prev) => [...prev, b.id])}
                />
              )}
              {allies.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {allies.map((id) => (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-xs text-cyan-200"
                    >
                      {BRAWLER_BY_ID[id]?.name}
                      <button type="button" onClick={() => setAllies((p) => p.filter((x) => x !== id))}>
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block font-mono-tech text-[10px] font-bold uppercase text-rose-300">
                Enemies ({enemies.length}/3 Optional)
              </label>
              {enemies.length < 3 && (
                <BrawlerSearchInput
                  placeholder="+ Add enemy..."
                  excludedIds={excluded}
                  primeIds={primeIds}
                  keepOpenOnSelect
                  onSelect={(b) => setEnemies((prev) => [...prev, b.id])}
                />
              )}
              {enemies.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {enemies.map((id) => (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-xs text-rose-200"
                    >
                      {BRAWLER_BY_ID[id]?.name}
                      <button type="button" onClick={() => setEnemies((p) => p.filter((x) => x !== id))}>
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Optional Note */}
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note (e.g. Swept mid lane, lost to Cordelius)..."
            className="w-full rounded-lg border border-slate-800 bg-[#0B0D11] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />

          {/* QuickStatPad */}
          {!myBrawler && (
            <p className="text-[11px] text-amber-300">
              Select <strong>My Brawler</strong> above, then tap 2-0 / 2-1 / 1-2 / 0-2 below to save.
            </p>
          )}
          <div className={!myBrawler ? 'pointer-events-none opacity-45' : ''}>
            <QuickStatPad
              kills={kills}
              deaths={deaths}
              damage={damage}
              isMvp={isMvp}
              onChangeKills={setKills}
              onChangeDeaths={setDeaths}
              onChangeDamage={setDamage}
              onToggleMvp={() => setIsMvp((v) => !v)}
              onSubmitSet={handleSubmitSet}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
