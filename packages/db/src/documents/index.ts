import path from "node:path";
import { createDb } from "../client.js";
import { readSharedEnvFallback, resolveRepoRoot } from "../shared/env.js";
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
  const mongoUri = readSharedEnvFallback("MONGODB_URI");
  if (mongoUri) {
    const dbName = readSharedEnvFallback("MONGODB_DB_NAME") || "satyaki_pdf";
    return new MongoDocumentRepository(mongoUri, dbName);
  }

  const databaseUrl = readSharedEnvFallback("DATABASE_URL");
  if (databaseUrl) {
    return new DrizzleDocumentRepository(createDb(databaseUrl));
  }

  const sqlitePath =
    process.env.PDF_SQLITE_PATH?.trim() ||
    path.join(resolveRepoRoot(), ".data", "document-artifacts.sqlite");
  return new SqliteDocumentRepository(path.resolve(sqlitePath));
}
