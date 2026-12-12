import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { MongoPdfRepository } from "./mongoRepository.js";
import type { PdfRepository } from "./repository.js";
import { SqlitePdfRepository } from "./sqliteRepository.js";

export * from "./repository.js";
export * from "./storage.js";
export { MongoPdfRepository } from "./mongoRepository.js";
export { SqlitePdfRepository } from "./sqliteRepository.js";

function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (cwd.endsWith(path.join("apps", "api"))) {
    return path.resolve(cwd, "..", "..");
  }
  if (cwd.endsWith(path.join("apps", "worker", "pdf-worker"))) {
    return path.resolve(cwd, "..", "..", "..");
  }
  return cwd;
}

function readSharedEnvFallback(key: string): string | undefined {
  const direct = process.env[key]?.trim();
  if (direct) return direct;

  const apiEnvPath = path.join(resolveRepoRoot(), "apps", "api", ".env");
  if (!existsSync(apiEnvPath)) return undefined;

  try {
    const lines = readFileSync(apiEnvPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const k = trimmed.slice(0, eq).trim();
      if (k !== key) continue;
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (val) return val;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function createPdfRepositoryFromEnv(): PdfRepository {
  const mongoUri = readSharedEnvFallback("MONGODB_URI");
  if (mongoUri) {
    const dbName = readSharedEnvFallback("MONGODB_DB_NAME") || "satyaki_pdf";
    return new MongoPdfRepository(mongoUri, dbName);
  }
  const sqlitePath =
    process.env.PDF_SQLITE_PATH?.trim() ||
    path.join(resolveRepoRoot(), ".data", "pdf-agent.sqlite");
  return new SqlitePdfRepository(path.resolve(sqlitePath));
}
