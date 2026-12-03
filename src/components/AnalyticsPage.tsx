import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Check,
  Database,
  Download,
  Edit3,
  Flame,
  Lightbulb,
  Play,
  PlusCircle,
  Skull,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { ACTIVE_BRAWLERS, BRAWLER_BY_ID } from '../data/brawlers';
import { MAP_BY_ID, RANKED_MAPS } from '../data/maps';
import {
  analyzeMatchPostMortem,
  computeModeMastery,
  getMatchCompEdge,
} from '../engine/matchHistoryEngine';
import { dbExportBinary, dbExportSqlDump, dbRunSelectQuery, SqlQueryResult } from '../engine/sqliteDb';
import { LoggedMatch, MatchOutcome, NemesisStat, PersonalBrawlerStats } from '../types';
import { CategoryBadge } from './PrimeBadge';

interface AnalyticsPageProps {
  sqliteReady: boolean;
  history: LoggedMatch[];
  stats: Record<string, PersonalBrawlerStats>;
  nemesisStats: Record<string, NemesisStat>;
  onOpenAddMatch: () => void;
  onUpdateMatch: (updated: LoggedMatch) => void;
  onDeleteMatch: (id: string) => void;
  onImportHistory: (matches: LoggedMatch[]) => void;
  onClearHistory: () => void;
}

const OUTCOME_BADGE: Record<MatchOutcome, { label: string; style: string; stripe: string }> = {
  win_mvp: {
    label: 'WIN + MVP',
    style: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
    stripe: 'border-l-amber-400',
  },
  win: {
    label: 'WIN',
    style: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
    stripe: 'border-l-emerald-400',
  },
  loss_mvp: {
    label: 'LOSS (MVP)',
    style: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300',
    stripe: 'border-l-cyan-400',
  },
  loss: {
    label: 'LOSS',
    style: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
    stripe: 'border-l-rose-500',
  },
};

const SQL_PRESETS: { label: string; sql: string }[] = [
  {
    label: 'Top MVP Carries',
    sql: "SELECT my_brawler_id AS brawler, COUNT(*) AS games, SUM(CASE WHEN outcome='win_mvp' THEN 1 ELSE 0 END) AS win_mvps FROM matches GROUP BY my_brawler_id ORDER BY win_mvps DESC, games DESC;",
  },
  {
    label: 'Best KDA Brawlers',
    sql: 'SELECT my_brawler_id AS brawler, COUNT(*) AS kd_games, ROUND(AVG(kills), 1) AS avg_k, ROUND(AVG(deaths), 1) AS avg_d FROM matches WHERE kills IS NOT NULL AND deaths IS NOT NULL GROUP BY my_brawler_id ORDER BY (SUM(kills) * 1.0 / MAX(1, SUM(deaths))) DESC;',
  },
  {
    label: 'Mode Win Breakdown',
    sql: "SELECT mode, COUNT(*) AS games, SUM(CASE WHEN outcome IN ('win','win_mvp') THEN 1 ELSE 0 END) AS wins FROM matches GROUP BY mode ORDER BY wins DESC;",
  },
  {
    label: 'High-Death Losses',
    sql: "SELECT my_brawler_id AS brawler, map_id AS map, kills, deaths, notes FROM matches WHERE outcome IN ('loss','loss_mvp') AND deaths >= 4 ORDER BY deaths DESC;",
  },
];

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  sqliteReady,
  history,
  stats,
  nemesisStats,
  onOpenAddMatch,
  onUpdateMatch,
  onDeleteMatch,
  onImportHistory,
  onClearHistory,
}) => {
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<LoggedMatch | null>(null);
  const [logFilter, setLogFilter] = useState<'all' | 'wins' | 'losses' | 'upsets'>('all');

  const [sqlText, setSqlText] = useState(SQL_PRESETS[0].sql);
  const [sqlResult, setSqlResult] = useState<SqlQueryResult | null>(null);

  const enrichedHistory = useMemo(
    () =>
      history.map((m) => {
        const edge = getMatchCompEdge(m);
        const isWin = m.outcome === 'win' || m.outcome === 'win_mvp';
        const isUpsetWin = isWin && m.enemies.length > 0 && edge <= -5;
        return { match: m, edge, isWin, isUpsetWin };
      }),
    [history]
  );

  const overall = useMemo(() => {
    const games = history.length;
    const wins = enrichedHistory.filter((x) => x.isWin).length;
    const mvps = history.filter((m) => m.outcome === 'win_mvp' || m.outcome === 'loss_mvp').length;
    const upsetWins = enrichedHistory.filter((x) => x.isUpsetWin).length;
    const wr = games > 0 ? Math.round((wins / games) * 100) : 0;
    const mvpRate = games > 0 ? Math.round((mvps / games) * 100) : 0;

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
    return { games, wins, losses: games - wins, mvps, mvpRate, upsetWins, wr, avgKda, totalK, totalD };
  }, [history, enrichedHistory]);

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

  const recent15 = useMemo(() => [...enrichedHistory].slice(0, 15).reverse(), [enrichedHistory]);

  const filteredMatches = useMemo(() => {
    return enrichedHistory.filter((item) => {
      if (logFilter === 'wins') return item.isWin;
      if (logFilter === 'losses') return !item.isWin;
      if (logFilter === 'upsets') return item.isUpsetWin;
      return true;
    });
  }, [enrichedHistory, logFilter]);

  const downloadFile = (content: BlobPart, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunSql = (query = sqlText) => {
    setSqlText(query);
    setSqlResult(dbRunSelectQuery(query));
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

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-white">
            Player Intel & SQLite Match Database
          </h2>
          <p className="text-xs text-slate-400">
            Performance metrics, mode heatmap, upset wins, and editable match history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAddMatch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Add Old Match
          </button>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono-tech text-xs font-bold ${
              sqliteReady
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            {sqliteReady ? 'SQLite Active' : 'Fallback Storage'}
          </span>
          <button
            type="button"
            onClick={() => setImportOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#13161D] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          {history.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => downloadFile(dbExportSqlDump(), 'brawlmaxxed-matches.sql', 'text/sql')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
              >
                <Download className="h-3.5 w-3.5" />
                Export .SQL
              </button>
              {sqliteReady && (
                <button
                  type="button"
                  onClick={() => {
                    const bin = dbExportBinary();
                    if (bin) downloadFile(new Uint8Array(bin).buffer, 'brawlmaxxed.db', 'application/octet-stream');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                >
                  <Database className="h-3.5 w-3.5" />
                  Export .DB
                </button>
              )}
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {importOpen && (
        <div className="rounded-xl border border-slate-800 bg-[#13161D] p-4">
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={3}
            placeholder="Paste JSON array of matches to import into SQLite..."
            className="w-full rounded-lg border border-slate-800 bg-[#0B0D11] p-2.5 font-mono-tech text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          />
          {importError && <p className="mt-1 text-xs text-rose-400">{importError}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-3 py-1 text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImport}
              className="rounded-lg bg-cyan-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-cyan-400"
            >
              Import into SQLite
            </button>
          </div>
        </div>
      )}

      {/* Big Hero KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Win Rate</div>
          <div className="mt-1 font-mono-tech text-4xl font-extrabold text-cyan-300">{overall.wr}%</div>
          <div className="mt-1 text-xs text-slate-400">
            {overall.wins}W – {overall.losses}L ({overall.games} games)
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Average KDA</div>
          <div className="mt-1 font-mono-tech text-4xl font-extrabold text-white">
            {overall.avgKda ?? '—'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {overall.totalK} Kills / {overall.totalD} Deaths
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">MVP Rate</div>
          <div className="mt-1 font-mono-tech text-4xl font-extrabold text-amber-300">
            {overall.mvpRate}%
          </div>
          <div className="mt-1 text-xs text-slate-400">{overall.mvps} Total MVPs</div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Upset Wins
          </div>
          <div className="mt-1 font-mono-tech text-4xl font-extrabold text-emerald-300">
            {overall.upsetWins}
          </div>
          <div className="mt-1 text-xs text-slate-400">Won with underdog comp</div>
        </div>

        {/* Recent 15 Form Chart */}
        <div className="col-span-2 rounded-xl border border-slate-800/80 bg-[#13161D] p-4 lg:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Recent Form</span>
            <Activity className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          {recent15.length === 0 ? (
            <div className="mt-4 text-xs text-slate-500">No matches yet</div>
          ) : (
            <div className="mt-3 flex h-12 items-end gap-1">
              {recent15.map((item) => {
                const height =
                  item.match.outcome === 'win_mvp'
                    ? '100%'
                    : item.isWin
                    ? '75%'
                    : item.match.outcome === 'loss_mvp'
                    ? '50%'
                    : '30%';
                const color =
                  item.match.outcome === 'win_mvp'
                    ? 'bg-amber-400'
                    : item.isWin
                    ? 'bg-emerald-400'
                    : item.match.outcome === 'loss_mvp'
                    ? 'bg-cyan-400/70'
                    : 'bg-rose-500/80';
                return (
                  <div
                    key={item.match.id}
                    title={`${BRAWLER_BY_ID[item.match.myBrawlerId]?.name ?? ''} • ${item.match.outcome}`}
                    className={`flex-1 rounded-t ${color}`}
                    style={{ height }}
                  />
                );
              })}
            </div>
          )}
          <div className="mt-1.5 text-[10px] text-slate-500">Last {recent15.length} matches</div>
        </div>
      </div>

      {/* Mode Mastery Heatmap + Brawler Mastery */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Mode Heatmap */}
        <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4 lg:col-span-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Flame className="h-4 w-4 text-amber-400" />
            Mode Mastery Heatmap
          </div>
          <div className="space-y-2.5">
            {modeMastery.map((mm) => (
              <div key={mm.mode} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">{mm.mode}</span>
                  <span className="font-mono-tech text-slate-400">
                    {mm.games > 0 ? `${mm.winRate}% (${mm.wins}W-${mm.games - mm.wins}L)` : 'No games'}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      mm.games === 0
                        ? 'bg-slate-700'
                        : mm.winRate >= 60
                        ? 'bg-emerald-400'
                        : mm.winRate >= 45
                        ? 'bg-cyan-400'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${mm.games > 0 ? Math.max(8, mm.winRate) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Brawler Mastery Leaderboard + Nemeses */}
        <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Award className="h-4 w-4 text-amber-400" />
              Your Best Brawlers & Mastery Boost
            </div>
            {topNemeses.length > 0 && (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-rose-300">
                <Skull className="h-3.5 w-3.5" />
                Top Nemesis: {BRAWLER_BY_ID[topNemeses[0].enemyId]?.name} ({topNemeses[0].wins}W-{topNemeses[0].losses}L)
              </span>
            )}
          </div>

          {topBrawlers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
              Log matches in the Draft Coach tab to build your Brawler Mastery leaderboard.
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {topBrawlers.slice(0, 8).map(({ brawler, stats: s }) => {
                const losses = s.games - s.wins;
                return (
                  <div
                    key={brawler.id}
                    className="rounded-lg border border-slate-800 bg-[#0E1117] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-white">{brawler.name}</span>
                        <CategoryBadge category={brawler.tacticalCategory} />
                      </div>
                      <span
                        className={`font-mono-tech text-xs font-extrabold ${
                          s.masteryDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {s.masteryDelta >= 0 ? `+${s.masteryDelta}` : s.masteryDelta}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between font-mono-tech text-[11px] text-slate-400">
                      <span className="text-cyan-300">
                        {s.wins}W-{losses}L ({s.winRate}%)
                      </span>
                      <span>{s.avgKda !== null ? `${s.avgKda} KDA` : '— KDA'}</span>
                      <span className="text-amber-300">{s.mvps} MVP</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Preset SQL Analytics Console */}
      <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <Terminal className="h-4 w-4" />
            Preset SQL Analytics & Live Query
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SQL_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => handleRunSql(p.sql)}
                className="rounded-md border border-slate-800 bg-[#0B0D11] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={sqlText}
            onChange={(e) => setSqlText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleRunSql()}
            className="flex-1 rounded-lg border border-slate-800 bg-[#0B0D11] px-3 py-2 font-mono-tech text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleRunSql()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            <Play className="h-3.5 w-3.5" />
            Run SQL
          </button>
        </div>

        {sqlResult && (
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#0B0D11]">
            {sqlResult.error ? (
              <div className="p-3 text-xs text-rose-400">{sqlResult.error}</div>
            ) : sqlResult.rows.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">Query returned 0 rows.</div>
            ) : (
              <table className="w-full text-left font-mono-tech text-xs">
                <thead className="border-b border-slate-800 bg-[#13161D] text-[10px] uppercase text-slate-400">
                  <tr>
                    {sqlResult.columns.map((c) => (
                      <th key={c} className="px-3 py-2">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {sqlResult.rows.map((row, ri) => (
                    <tr key={ri} className="hover:bg-slate-800/30">
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-3 py-2 text-slate-200">
                          {cell === null ? 'NULL' : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* 1-Glance Match Log with Inline Editing */}
      <div className="rounded-xl border border-slate-800/80 bg-[#13161D] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
            1-Glance Match Log & Post-Mortem ({filteredMatches.length})
          </div>
          <div className="flex gap-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'wins', label: 'Wins' },
                { id: 'losses', label: 'Losses' },
                { id: 'upsets', label: 'Upset Wins' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLogFilter(f.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                  logFilter === f.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-[#0B0D11] text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredMatches.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            No matches match this filter.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredMatches.map(({ match: m, edge, isUpsetWin }) => {
              const b = BRAWLER_BY_ID[m.myBrawlerId];
              const map = MAP_BY_ID[m.mapId];
              const badge = OUTCOME_BADGE[m.outcome];
              const isEditing = editingId === m.id && editDraft;

              if (isEditing && editDraft) {
                return (
                  <div
                    key={m.id}
                    className="space-y-2.5 rounded-lg border border-cyan-500/50 bg-[#0B0D11] p-3 text-xs"
                  >
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        value={editDraft.myBrawlerId}
                        onChange={(e) => setEditDraft({ ...editDraft, myBrawlerId: e.target.value })}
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
                        placeholder="Add personal note..."
                        className="min-w-[180px] flex-1 rounded border border-slate-700 bg-[#141821] px-2 py-1 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditDraft(null);
                        }}
                        className="px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateMatch(editDraft);
                          setEditingId(null);
                          setEditDraft(null);
                        }}
                        className="inline-flex items-center gap-1 rounded bg-cyan-500 px-3 py-1 text-xs font-bold text-slate-950"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={m.id}
                  className={`rounded-lg border border-slate-800/80 border-l-4 ${badge.stripe} bg-[#0E1117] p-3 text-xs`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-white">
                        {b?.name ?? m.myBrawlerId}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${badge.style}`}
                      >
                        {badge.label}
                      </span>
                      {m.setScore && (
                        <span className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-slate-200">
                          {m.setScore}
                        </span>
                      )}
                      {isUpsetWin && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-amber-300">
                          <Sparkles className="h-3 w-3" />
                          UPSET WIN (+2x)
                        </span>
                      )}
                      {typeof m.kills === 'number' && typeof m.deaths === 'number' && (
                        <span className="font-mono-tech text-[11px] font-bold text-slate-200">
                          {m.kills}K / {m.deaths}D
                        </span>
                      )}
                      {typeof m.damage === 'number' && m.damage > 0 && (
                        <span className="font-mono-tech text-[11px] font-semibold text-cyan-300">
                          {Math.round(m.damage / 1000)}k dmg
                        </span>
                      )}
                      <span className="text-slate-400">
                        • {map?.name ?? m.mapId} ({map?.mode})
                      </span>
                      <span className="font-mono-tech text-[10px] text-slate-500">
                        •{' '}
                        {new Intl.DateTimeFormat(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        }).format(new Date(m.timestamp))}
                      </span>
                      {m.enemies.length > 0 && (
                        <span className="font-mono-tech text-[10px] text-slate-500">
                          • Comp Edge: {edge > 0 ? `+${edge}` : edge}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id);
                          setEditDraft({ ...m });
                        }}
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

                  {m.enemies.length > 0 && (
                    <div className="mt-1 text-[11px] text-slate-400">
                      vs {m.enemies.map((id) => BRAWLER_BY_ID[id]?.name ?? id).join(', ')}
                    </div>
                  )}

                  <div className="mt-2 flex items-start gap-1.5 rounded bg-[#141821] px-2.5 py-1.5 text-[11px] text-slate-300">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <div>
                      <span>{analyzeMatchPostMortem(m)}</span>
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
  );
};
