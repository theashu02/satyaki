import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { GeneratedImageRecord } from "@satyaki/types";
import { imageListPage, type ImageCatalogStore } from "./repository.js";

export class SqliteImageCatalog implements ImageCatalogStore {
  private readonly db: Database;

  constructor(filename: string) {
    mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
    this.db = new Database(filename, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS generated_images (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        record_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS generated_images_owner_created_idx
        ON generated_images (owner_id, created_at DESC, id DESC);
    `);
  }

  close() {
    this.db.close();
  }

  async list(ownerId: string, params?: { limit?: number; offset?: number }) {
    const { limit, offset } = imageListPage(params);
    const rows = this.db
      .query<{ record_json: string }, [string, number, number]>(
        "SELECT record_json FROM generated_images WHERE owner_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
      )
      .all(ownerId, limit, offset);
    const total =
      this.db
        .query<{ total: number }, [string]>(
          "SELECT COUNT(*) AS total FROM generated_images WHERE owner_id = ?",
        )
        .get(ownerId)?.total ?? 0;
    return {
      items: rows.map((row) => JSON.parse(row.record_json) as GeneratedImageRecord),
      total,
      limit,
      offset,
    };
  }

  async get(ownerId: string, id: string) {
    const row = this.db
      .query<{ record_json: string }, [string, string]>(
        "SELECT record_json FROM generated_images WHERE owner_id = ? AND id = ?",
      )
      .get(ownerId, id);
    return row ? (JSON.parse(row.record_json) as GeneratedImageRecord) : null;
  }

  async upsert(ownerId: string, record: GeneratedImageRecord) {
    this.db
      .query(
        `INSERT INTO generated_images (id, owner_id, created_at, record_json) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET created_at = excluded.created_at, record_json = excluded.record_json
       WHERE generated_images.owner_id = excluded.owner_id`,
      )
      .run(record.id, ownerId, record.createdAt, JSON.stringify(record));
  }

  async remove(ownerId: string, id: string) {
    const row = this.db
      .query<{ record_json: string }, [string, string]>(
        "DELETE FROM generated_images WHERE owner_id = ? AND id = ? RETURNING record_json",
      )
      .get(ownerId, id);
    return row ? (JSON.parse(row.record_json) as GeneratedImageRecord) : null;
  }
}
