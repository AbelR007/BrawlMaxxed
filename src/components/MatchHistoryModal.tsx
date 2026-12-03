import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Database,
  Download,
  Edit3,
  Flame,
  Lightbulb,
  Skull,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { ACTIVE_BRAWLERS, BRAWLER_BY_ID } from '../data/brawlers';
import { MAP_BY_ID, RANKED_MAPS } from '../data/maps';
import { analyzeMatchPostMortem, computeModeMastery } from '../engine/matchHistoryEngine';
import { dbExportBinary, dbExportSqlDump } from '../engine/sqliteDb';
import { LoggedMatch, MatchOutcome, NemesisStat, PersonalBrawlerStats } from '../types';
import { CategoryBadge } from './PrimeBadge';

interface MatchHistoryModalProps {
  isOpen: boolean;
  sqliteReady: boolean;
  history: LoggedMatch[];
  stats: Record<string, PersonalBrawlerStats>;
  nemesisStats: Record<string, NemesisStat>;
  onClose: () => void;
  onUpdateMatch: (updated: LoggedMatch) => void;
  onDeleteMatch: (id: string) => void;
  onImportHistory: (matches: LoggedMatch[]) => void;
  onClearHistory: () => void;
}

const OUTCOME_BADGE: Record<MatchOutcome, { label: string; style: string }> = {
  win_mvp: { label: 'WIN + MVP', style: 'border-amber-400/50 bg-amber-500/15 text-amber-300' },
  win: { label: 'WIN', style: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300' },
  loss_mvp: { label: 'LOSS (MVP)', style: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300' },
  loss: { label: 'LOSS', style: 'border-rose-400/40 bg-rose-500/15 text-rose-300' },
};

export const MatchHistoryModal: React.FC<MatchHistoryModalProps> = ({
  isOpen,
  sqliteReady,
  history,
  stats,
  nemesisStats,
  onClose,
  onUpdateMatch,
  onDeleteMatch,
  onImportHistory,
  onClearHistory,
}) => {
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');

  // Inline match editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<LoggedMatch | null>(null);

  const overall = useMemo(() => {
    const games = history.length;
    const wins = history.filter((m) => m.outcome === 'win' || m.outcome === 'win_mvp').length;
    const mvps = history.filter((m) => m.outcome === 'win_mvp' || m.outcome === 'loss_mvp').length;
    const wr = games > 0 ? Math.round((wins / games) * 100) : 0;

    let totalK = 0;
    let totalD = 0;
    let kdGames = 0;
    for (const m of history) {
      if (typeof m.kills === 'number' && typeof m.deaths === 'number') {
        totalK += m.kills;
        totalD += m.deaths;
        kdGames++;
      }
    }
    const avgKda = kdGames > 0 ? (totalK / Math.max(1, totalD)).toFixed(2) : null;
    return { games, wins, losses: games - wins, mvps, wr, avgKda };
  }, [history]);

  const modeMastery = useMemo(() => computeModeMastery(history), [history]);

  const topBrawlers = useMemo(() => {
    return Object.entries(stats)
      .map(([id, s]) => ({ brawler: BRAWLER_BY_ID[id], stats: s }))
      .filter((x) => Boolean(x.brawler))
      .sort((a, b) => b.stats.masteryDelta - a.stats.masteryDelta || b.stats.games - a.stats.games);
  }, [stats]);

  const topNemeses = useMemo(() => {
    return Object.values(nemesisStats)
      .filter((n) => n.losses >= 2 && n.lossRate >= 50 && BRAWLER_BY_ID[n.enemyId])
      .sort((a, b) => b.losses - a.losses || b.lossRate - a.lossRate)
      .slice(0, 6);
  }, [nemesisStats]);

  if (!isOpen) return null;

  const downloadFile = (content: BlobPart, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSql = () => {
    const sql = dbExportSqlDump();
    downloadFile(sql, 'brawlmaxxed-matches.sql', 'text/sql');
  };

  const handleExportDb = () => {
    const bin = dbExportBinary();
    if (!bin) return;
    downloadFile(new Uint8Array(bin).buffer, 'brawlmaxxed.db', 'application/octet-stream');
  };

  const handleImport = () => {
    try {
      const parsed = JSON.parse(importText);
      if (!Array.isArray(parsed)) {
        setImportError('JSON must be an array of logged matches.');
        return;
      }
      const valid = parsed.filter(
        (m): m is LoggedMatch =>
          Boolean(m && typeof m.id === 'string' && typeof m.myBrawlerId === 'string' && typeof m.mapId === 'string')
      );
      if (valid.length === 0) {
        setImportError('No valid match entries found.');
        return;
      }
      onImportHistory(valid);
      setImportError('');
      setImportOpen(false);
      setImportText('');
    } catch {
      setImportError('Invalid JSON format.');
    }
  };

  const startEdit = (m: LoggedMatch) => {
    setEditingId(m.id);
    setEditDraft({ ...m });
  };

  const saveEdit = () => {
    if (editDraft) {
      onUpdateMatch(editDraft);
      setEditingId(null);
      setEditDraft(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#12151C] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Match Database & Post-Match Intel</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                    sqliteReady
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-700 bg-slate-800 text-slate-400'
                  }`}
                >
                  <Database className="h-3 w-3" />
                  {sqliteReady ? 'SQLite Active' : 'Storage Fallback'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Edit any match, add notes on what went wrong, or export your SQLite `.db` / `.sql` dump.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setImportOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </button>
            {history.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportSql}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .SQL
                </button>
                {sqliteReady && (
                  <button
                    type="button"
                    onClick={handleExportDb}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <Database className="h-3.5 w-3.5" />
                    Export .DB
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              </>
            )}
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
          <div className="border-b border-slate-800 bg-[#0D1016] px-5 py-3">
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={3}
              placeholder="Paste JSON array of matches to import into SQLite..."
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
                Import into SQLite
              </button>
            </div>
          </div>
        )}

        {/* Summary KPIs + Mode Mastery Heatmap */}
        <div className="space-y-3 border-b border-slate-800 bg-[#0E1117] px-5 py-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="rounded-lg border border-slate-800/80 bg-[#131720] px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Matches</div>
              <div className="font-mono-tech text-base font-extrabold text-white">{overall.games}</div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#131720] px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Record</div>
              <div className="font-mono-tech text-base font-extrabold text-emerald-300">
                {overall.wins}W - {overall.losses}L
              </div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#131720] px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Win Rate</div>
              <div className="font-mono-tech text-base font-extrabold text-cyan-300">{overall.wr}%</div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#131720] px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Total MVPs</div>
              <div className="font-mono-tech text-base font-extrabold text-amber-300">{overall.mvps}</div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#131720] px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Avg KDA</div>
              <div className="font-mono-tech text-base font-extrabold text-purple-300">
                {overall.avgKda ?? '—'}
              </div>
            </div>
          </div>

          {/* Mode Mastery Heatmap */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Flame className="h-3 w-3 text-amber-400" />
              Mode Mastery Heatmap
            </div>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {modeMastery.map((mm) => {
                const heatClass =
                  mm.games === 0
                    ? 'border-slate-800 bg-[#131720] text-slate-500'
                    : mm.winRate >= 60
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : mm.winRate >= 45
                    ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-200';
                return (
                  <div key={mm.mode} className={`rounded-lg border px-2.5 py-1.5 ${heatClass}`}>
                    <div className="truncate text-[10px] font-bold uppercase">{mm.mode}</div>
                    <div className="mt-0.5 flex items-baseline justify-between font-mono-tech text-xs font-extrabold">
                      <span>{mm.games > 0 ? `${mm.winRate}%` : '—'}</span>
                      <span className="text-[10px] font-medium opacity-80">
                        {mm.wins}W-{mm.games - mm.wins}L
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-12">
          {/* Left: Mastery & Nemeses */}
          <div className="space-y-4 md:col-span-5">
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Award className="h-3.5 w-3.5" />
                Learned Brawler Mastery
              </div>
              {topBrawlers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 p-4 text-xs text-slate-500">
                  No matches logged yet.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {topBrawlers.map(({ brawler, stats: s }) => {
                    const losses = s.games - s.wins;
                    return (
                      <div
                        key={brawler.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0E1117] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{brawler.name}</span>
                          <CategoryBadge category={brawler.tacticalCategory} />
                        </div>
                        <div className="flex items-center gap-2 font-mono-tech text-[11px]">
                          <span className="font-bold text-cyan-300">
                            {s.wins}W-{losses}L
                          </span>
                          {s.avgKda !== null && <span className="text-purple-300">{s.avgKda} KDA</span>}
                          {s.mvps > 0 && <span className="font-bold text-amber-300">{s.mvps} MVP</span>}
                          <span
                            className={`rounded px-1.5 py-0.5 font-bold ${
                              s.masteryDelta >= 0
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {s.masteryDelta >= 0 ? `+${s.masteryDelta}` : s.masteryDelta}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                <Skull className="h-3.5 w-3.5" />
                Enemy Nemeses
              </div>
              {topNemeses.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-500">
                  No nemesis detected yet (2+ losses vs an enemy).
                </div>
              ) : (
                <div className="space-y-1.5">
                  {topNemeses.map((n) => {
                    const enemy = BRAWLER_BY_ID[n.enemyId];
                    if (!enemy) return null;
                    return (
                      <div
                        key={n.enemyId}
                        className="flex items-center justify-between rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-rose-200">{enemy.name}</span>
                        <span className="font-mono-tech text-[11px] font-bold text-rose-300">
                          {n.wins}W-{n.losses}L ({n.lossRate}% Loss)
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Editable Match Log + Post-Mortem */}
          <div className="md:col-span-7">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
              Match Log & Post-Match Diagnosis (Click Edit to Modify)
            </div>
            {history.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 p-4 text-xs text-slate-500">
                Logged matches appear here with automated matchup diagnosis and inline editing.
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((m) => {
                  const b = BRAWLER_BY_ID[m.myBrawlerId];
                  const map = MAP_BY_ID[m.mapId];
                  const badge = OUTCOME_BADGE[m.outcome];
                  const isEditing = editingId === m.id && editDraft;
                  const diagnosis = analyzeMatchPostMortem(m);

                  if (isEditing && editDraft) {
                    return (
                      <div
                        key={m.id}
                        className="space-y-2.5 rounded-lg border border-cyan-500/50 bg-[#0E1117] p-3 text-xs"
                      >
                        <div className="grid gap-2 sm:grid-cols-3">
                          <select
                            value={editDraft.myBrawlerId}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, myBrawlerId: e.target.value })
                            }
                            className="rounded border border-slate-700 bg-[#141821] px-2 py-1.5 text-xs text-white"
                          >
                            {ACTIVE_BRAWLERS.map((ab) => (
                              <option key={ab.id} value={ab.id}>
                                {ab.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={editDraft.mapId}
                            onChange={(e) => setEditDraft({ ...editDraft, mapId: e.target.value })}
                            className="rounded border border-slate-700 bg-[#141821] px-2 py-1.5 text-xs text-white"
                          >
                            {RANKED_MAPS.map((rm) => (
                              <option key={rm.id} value={rm.id}>
                                {rm.name} ({rm.mode})
                              </option>
                            ))}
                          </select>

                          <select
                            value={editDraft.outcome}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, outcome: e.target.value as MatchOutcome })
                            }
                            className="rounded border border-slate-700 bg-[#141821] px-2 py-1.5 text-xs text-white"
                          >
                            <option value="win_mvp">WIN + MVP</option>
                            <option value="win">WIN</option>
                            <option value="loss_mvp">LOSS (MVP)</option>
                            <option value="loss">LOSS</option>
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="text-[11px] text-slate-400">Kills</label>
                          <input
                            type="number"
                            min={0}
                            value={editDraft.kills ?? ''}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                kills: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                            className="w-14 rounded border border-slate-700 bg-[#141821] px-2 py-1 font-mono-tech text-xs text-white"
                          />
                          <label className="text-[11px] text-slate-400">Deaths</label>
                          <input
                            type="number"
                            min={0}
                            value={editDraft.deaths ?? ''}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                deaths: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                            className="w-14 rounded border border-slate-700 bg-[#141821] px-2 py-1 font-mono-tech text-xs text-white"
                          />
                          <input
                            type="text"
                            value={editDraft.notes ?? ''}
                            onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })}
                            placeholder="Add note (e.g. Overextended in late gas)..."
                            className="min-w-[180px] flex-1 rounded border border-slate-700 bg-[#141821] px-2 py-1 text-xs text-white"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditDraft(null);
                            }}
                            className="rounded px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={saveEdit}
                            className="inline-flex items-center gap-1 rounded bg-cyan-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save to SQLite
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={m.id}
                      className="rounded-lg border border-slate-800 bg-[#0E1117] p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white">{b?.name ?? m.myBrawlerId}</span>
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${badge.style}`}
                            >
                              {badge.label}
                            </span>
                            {typeof m.kills === 'number' && typeof m.deaths === 'number' && (
                              <span className="font-mono-tech text-[10px] font-bold text-purple-300">
                                {m.kills}K / {m.deaths}D
                              </span>
                            )}
                            <span className="text-[11px] text-slate-400">
                              • {map?.name ?? m.mapId}
                            </span>
                          </div>
                          {m.enemies.length > 0 && (
                            <div className="mt-1 text-[11px] text-slate-400">
                              vs {m.enemies.map((id) => BRAWLER_BY_ID[id]?.name ?? id).join(', ')}
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(m)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-cyan-300"
                            title="Edit match"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMatch(m.id)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                            title="Delete match"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 flex items-start gap-1.5 rounded bg-[#141821] px-2.5 py-1.5 text-[11px] text-slate-300">
                        <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <div>
                          <span>{diagnosis}</span>
                          {m.notes && (
                            <span className="mt-0.5 block font-medium text-cyan-300">
                              Note: {m.notes}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
