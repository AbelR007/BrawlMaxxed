import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import { MAP_BY_ID } from '../data/maps';
import { LoggedMatch, MatchOutcome, PickOrder, SetScore } from '../types';
import { HISTORY_STORAGE_KEY } from './matchHistoryEngine';

const SQLITE_STORAGE_KEY = 'brawlmaxxed_sqlite_v1';

let sqlPromise: Promise<SqlJsStatic> | null = null;
let dbInstance: Database | null = null;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  timestamp INTEGER NOT NULL,
  map_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  pick_order TEXT NOT NULL,
  my_brawler_id TEXT NOT NULL,
  allies_json TEXT NOT NULL,
  enemies_json TEXT NOT NULL,
  outcome TEXT NOT NULL,
  set_score TEXT,
  kills INTEGER,
  deaths INTEGER,
  damage INTEGER,
  notes TEXT
);
`;

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function persistDb(db: Database): void {
  try {
    const data = db.export();
    localStorage.setItem(SQLITE_STORAGE_KEY, uint8ToBase64(data));
  } catch {
    // ignore storage quota errors
  }
}

function insertMatchRow(db: Database, m: LoggedMatch): void {
  const mode = MAP_BY_ID[m.mapId]?.mode ?? 'Unknown';
  db.run(
    `INSERT OR REPLACE INTO matches
      (id, timestamp, map_id, mode, pick_order, my_brawler_id, allies_json, enemies_json, outcome, set_score, kills, deaths, damage, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      m.id,
      m.timestamp,
      m.mapId,
      mode,
      m.pickOrder,
      m.myBrawlerId,
      JSON.stringify(m.allies),
      JSON.stringify(m.enemies),
      m.outcome,
      m.setScore ?? null,
      typeof m.kills === 'number' ? m.kills : null,
      typeof m.deaths === 'number' ? m.deaths : null,
      typeof m.damage === 'number' ? m.damage : null,
      m.notes ?? null,
    ]
  );
}

function migrateColumns(db: Database): void {
  const cols = db.exec('PRAGMA table_info(matches)');
  const existing = new Set(cols[0]?.values.map((r) => String(r[1])) ?? []);
  if (!existing.has('set_score')) db.run('ALTER TABLE matches ADD COLUMN set_score TEXT;');
  if (!existing.has('damage')) db.run('ALTER TABLE matches ADD COLUMN damage INTEGER;');
}

export async function initSqliteDb(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => `${import.meta.env.BASE_URL}sql-wasm.wasm`,
    });
  }
  const SQL = await sqlPromise;
  const saved = localStorage.getItem(SQLITE_STORAGE_KEY);
  let db: Database;

  if (saved) {
    db = new SQL.Database(base64ToUint8(saved));
    db.run(SCHEMA_SQL);
    migrateColumns(db);
  } else {
    db = new SQL.Database();
    db.run(SCHEMA_SQL);
    // Migrate any existing JSON history into SQLite automatically
    try {
      const legacy = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && item.id && item.myBrawlerId) {
              insertMatchRow(db, item as LoggedMatch);
            }
          }
          persistDb(db);
        }
      }
    } catch {
      // ignore legacy migration error
    }
  }

  dbInstance = db;
  return db;
}

export function dbGetAllMatches(): LoggedMatch[] {
  if (!dbInstance) return [];
  const res = dbInstance.exec(
    `SELECT id, timestamp, map_id, pick_order, my_brawler_id, allies_json, enemies_json, outcome, set_score, kills, deaths, damage, notes
     FROM matches ORDER BY timestamp DESC`
  );
  if (!res.length) return [];
  return res[0].values.map((row) => ({
    id: String(row[0]),
    timestamp: Number(row[1]),
    mapId: String(row[2]),
    pickOrder: String(row[3]) as PickOrder,
    myBrawlerId: String(row[4]),
    allies: JSON.parse(String(row[5] || '[]')),
    enemies: JSON.parse(String(row[6] || '[]')),
    outcome: String(row[7]) as MatchOutcome,
    setScore: row[8] !== null && row[8] !== undefined ? (String(row[8]) as SetScore) : undefined,
    kills: row[9] !== null && row[9] !== undefined ? Number(row[9]) : undefined,
    deaths: row[10] !== null && row[10] !== undefined ? Number(row[10]) : undefined,
    damage: row[11] !== null && row[11] !== undefined ? Number(row[11]) : undefined,
    notes: row[12] !== null && row[12] !== undefined ? String(row[12]) : undefined,
  }));
}

export function dbUpsertMatch(m: LoggedMatch): LoggedMatch[] {
  if (!dbInstance) return [];
  insertMatchRow(dbInstance, m);
  persistDb(dbInstance);
  return dbGetAllMatches();
}

export function dbDeleteMatch(id: string): LoggedMatch[] {
  if (!dbInstance) return [];
  dbInstance.run('DELETE FROM matches WHERE id = ?', [id]);
  persistDb(dbInstance);
  return dbGetAllMatches();
}

export function dbReplaceAllMatches(matches: LoggedMatch[]): LoggedMatch[] {
  if (!dbInstance) return [];
  dbInstance.run('DELETE FROM matches');
  for (const m of matches) {
    insertMatchRow(dbInstance, m);
  }
  persistDb(dbInstance);
  return dbGetAllMatches();
}

export function dbClearAllMatches(): LoggedMatch[] {
  if (!dbInstance) return [];
  dbInstance.run('DELETE FROM matches');
  persistDb(dbInstance);
  return [];
}

export interface SqlQueryResult {
  columns: string[];
  rows: (string | number | null)[][];
  error?: string;
}

export function dbRunSelectQuery(sql: string): SqlQueryResult {
  if (!dbInstance) {
    return { columns: [], rows: [], error: 'SQLite engine is not initialized yet.' };
  }
  const trimmed = sql.trim();
  if (!/^select\b/i.test(trimmed)) {
    return { columns: [], rows: [], error: 'Only SELECT queries are allowed in the analytics console.' };
  }
  try {
    const res = dbInstance.exec(trimmed);
    if (!res.length) return { columns: [], rows: [] };
    return {
      columns: res[0].columns,
      rows: res[0].values.map((r) =>
        r.map((cell) => (cell === null || cell === undefined ? null : typeof cell === 'number' ? cell : String(cell)))
      ),
    };
  } catch (err) {
    return {
      columns: [],
      rows: [],
      error: err instanceof Error ? err.message : 'SQL query failed.',
    };
  }
}

export function dbExportBinary(): Uint8Array | null {
  if (!dbInstance) return null;
  return dbInstance.export();
}

function sqlEscape(val: string): string {
  return `'${val.replace(/'/g, "''")}'`;
}

export function dbExportSqlDump(): string {
  const rows = dbGetAllMatches();
  const lines = [
    '-- BrawlMaxxed SQLite Database Dump',
    `-- Exported: ${new Date().toISOString()}`,
    SCHEMA_SQL.trim(),
    '',
  ];
  for (const m of rows) {
    const mode = MAP_BY_ID[m.mapId]?.mode ?? 'Unknown';
    lines.push(
      `INSERT OR REPLACE INTO matches (id, timestamp, map_id, mode, pick_order, my_brawler_id, allies_json, enemies_json, outcome, set_score, kills, deaths, damage, notes) VALUES (${sqlEscape(
        m.id
      )}, ${m.timestamp}, ${sqlEscape(m.mapId)}, ${sqlEscape(mode)}, ${sqlEscape(
        m.pickOrder
      )}, ${sqlEscape(m.myBrawlerId)}, ${sqlEscape(JSON.stringify(m.allies))}, ${sqlEscape(
        JSON.stringify(m.enemies)
      )}, ${sqlEscape(m.outcome)}, ${m.setScore ? sqlEscape(m.setScore) : 'NULL'}, ${
        typeof m.kills === 'number' ? m.kills : 'NULL'
      }, ${typeof m.deaths === 'number' ? m.deaths : 'NULL'}, ${
        typeof m.damage === 'number' ? m.damage : 'NULL'
      }, ${m.notes ? sqlEscape(m.notes) : 'NULL'});`
    );
  }
  return lines.join('\n');
}
