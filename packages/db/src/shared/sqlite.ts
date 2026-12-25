import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

export function openSqliteDatabase(
  filename: string,
  extraPragmas?: string,
): Database {
  if (filename !== ":memory:") {
    mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
  }
  const db = new Database(filename, { create: true });
  db.exec(
    extraPragmas
      ? `PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; ${extraPragmas}`
      : "PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;",
  );
  return db;
}
