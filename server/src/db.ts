import { createHash, randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { misi } from "../../shared/rute/index.ts";
import type { MatchResult } from "../../shared/state.ts";

export interface PlayerRow { id: string; name: string; color: string }
export interface ProfileRow extends PlayerRow { played: number; stars: number }

const hash = (token: string): string => createHash("sha256").update(token).digest("hex");
const DAY_MS = 86_400_000;
const INACTIVE_DAYS = 180;
/** Tamu yang belum pernah main cepat dihapus supaya sesi yang dibuat berulang tidak memenuhi penyimpanan. */
const NEVER_PLAYED_DAYS = 7;

export class Database {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY, map_id TEXT NOT NULL, seed INTEGER NOT NULL, team_size INTEGER NOT NULL, outcome TEXT NOT NULL,
        stars INTEGER NOT NULL, score INTEGER NOT NULL, duration_ms INTEGER NOT NULL, sector INTEGER NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS run_riders (
        run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        player_id TEXT REFERENCES players(id) ON DELETE SET NULL,
        name TEXT NOT NULL, vehicle TEXT NOT NULL, arrived_ms INTEGER NOT NULL, items INTEGER NOT NULL, helped INTEGER NOT NULL, stalls INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS run_riders_run ON run_riders(run_id);
      CREATE INDEX IF NOT EXISTS run_riders_player ON run_riders(player_id);
      CREATE INDEX IF NOT EXISTS players_seen ON players(last_seen_at);
    `);
  }

  createPlayer(name: string, color: string): { player: PlayerRow; token: string } {
    const token = randomBytes(32).toString("base64url");
    const player = { id: randomUUID(), name, color };
    const now = Date.now();
    this.db.prepare("INSERT INTO players VALUES (?, ?, ?, ?, ?, ?)").run(player.id, name, color, hash(token), now, now);
    return { player, token };
  }

  byToken(token: string): PlayerRow | null {
    const row = this.db.prepare("SELECT id, name, color FROM players WHERE token_hash = ?").get(hash(token)) as PlayerRow | undefined;
    if (!row) return null;
    this.db.prepare("UPDATE players SET last_seen_at = ? WHERE id = ?").run(Date.now(), row.id);
    return { ...row };
  }

  updatePlayer(id: string, name: string, color: string): void {
    this.db.prepare("UPDATE players SET name = ?, color = ? WHERE id = ?").run(name, color, id);
  }

  profile(p: PlayerRow): ProfileRow {
    const row = this.db
      .prepare("SELECT COUNT(DISTINCT r.id) AS played, COALESCE(SUM(r.stars), 0) AS stars FROM runs r JOIN run_riders rp ON rp.run_id = r.id WHERE rp.player_id = ?")
      .get(p.id) as { played: number; stars: number };
    return { ...p, played: row.played, stars: row.stars };
  }

  /** `playerIds` memetakan id sesi ke id pemain. Hanya dipanggil oleh ruang. */
  saveRun(result: MatchResult, seed: number, playerIds: ReadonlyMap<string, string>): void {
    const { sectors } = misi(result.misi);
    const reached = Math.max(0, ...result.players.map((p) => p.reached));
    const furthest = (sectors.find((q) => reached < q.to) ?? sectors[sectors.length - 1]).id;
    this.db.exec("BEGIN");
    try {
      this.db.prepare("INSERT INTO runs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(result.runId, result.misi, seed, result.players.length, result.outcome, result.stars, result.points, result.durationMs, furthest, Date.now());
      const add = this.db.prepare("INSERT INTO run_riders VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
      for (const p of result.players) {
        const id = playerIds.get(p.id);
        const known = id && this.db.prepare("SELECT 1 FROM players WHERE id = ?").get(id) ? id : null;
        add.run(result.runId, known, p.name, p.pick, p.arrivedMs, p.items, p.helped, p.stalls);
      }
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  run(id: string): object | null {
    const run = this.db
      .prepare("SELECT id, map_id AS mapId, team_size AS teamSize, outcome, stars, score, duration_ms AS durationMs, sector, created_at AS createdAt FROM runs WHERE id = ?")
      .get(id);
    if (!run) return null;
    const players = this.db
      .prepare("SELECT name, vehicle, arrived_ms AS arrivedMs, items, helped, stalls FROM run_riders WHERE run_id = ?")
      .all(id);
    return { ...run, players: players.map((p) => ({ ...p })) };
  }

  /** Menghapus tamu yang lama tidak aktif. Riwayat permainannya tetap ada tanpa kaitan ke pemain. */
  purgeInactive(now = Date.now()): number {
    const stale = this.db.prepare(`
      DELETE FROM players WHERE last_seen_at < ?
        AND (last_seen_at < ? OR NOT EXISTS (SELECT 1 FROM run_riders WHERE player_id = players.id))
    `);
    return Number(stale.run(now - NEVER_PLAYED_DAYS * DAY_MS, now - INACTIVE_DAYS * DAY_MS).changes);
  }

  close(): void {
    this.db.close();
  }
}
