import path from "node:path";
import { createDb } from "../client.js";
import {
  resolveDatabaseBackendFromEnv,
  resolveRepoRoot,
} from "../shared/env.js";
import { DrizzleDocumentRepository } from "./drizzleRepository.js";
import { MongoDocumentRepository } from "./mongoRepository.js";
import type { DocumentRepository } from "./repository.js";
import { SqliteDocumentRepository } from "./sqliteRepository.js";

export * from "./repository.js";
export * from "./storage.js";
export { DrizzleDocumentRepository } from "./drizzleRepository.js";
export { MongoDocumentRepository } from "./mongoRepository.js";
export { SqliteDocumentRepository } from "./sqliteRepository.js";

export function createDocumentRepositoryFromEnv(): DocumentRepository {
  const backend = resolveDatabaseBackendFromEnv();
  if (backend.kind === "mongo") {
    return new MongoDocumentRepository(backend.uri, backend.dbName);
  }
  if (backend.kind === "postgres") {
    return new DrizzleDocumentRepository(createDb(backend.databaseUrl));
  }

  const configuredSqlitePath = process.env.PDF_SQLITE_PATH?.trim();
  if (!configuredSqlitePath && process.env.NODE_ENV === "production") {
    throw new Error(
      "Document repository requires MONGODB_URI, DATABASE_URL, or an explicit PDF_SQLITE_PATH in production.",
    );
  }
  const sqlitePath =
    configuredSqlitePath ||
    path.join(resolveRepoRoot(), ".data", "document-artifacts.sqlite");
  return new SqliteDocumentRepository(path.resolve(sqlitePath));
}
