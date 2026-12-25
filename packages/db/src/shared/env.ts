import { readFileSync } from "node:fs";
import path from "node:path";

const envFileCache = new Map<string, Map<string, string> | null>();

/**
 * Resolves the monorepo root when invoked from `apps/api` or `apps/worker`.
 */
export function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (
    cwd.endsWith(path.join("apps", "api")) ||
    cwd.endsWith(path.join("apps", "worker"))
  ) {
    return path.resolve(cwd, "..", "..");
  }
  return cwd;
}

function loadEnvFileOnce(filePath: string): Map<string, string> | null {
  if (envFileCache.has(filePath)) {
    return envFileCache.get(filePath) ?? null;
  }

  let raw: string;
  try {
    raw = readFileSync(filePath, "utf8");
  } catch {
    envFileCache.set(filePath, null);
    return null;
  }

  const parsed = new Map<string, string>();
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    const val = trimmed
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (val) parsed.set(k, val);
  }

  envFileCache.set(filePath, parsed);
  return parsed;
}

/**
 * Reads an environment variable from `process.env` with a cached `apps/api/.env`
 * fallback for local monorepo tooling.
 */
export function readSharedEnvFallback(key: string): string | undefined {
  const direct = process.env[key]?.trim();
  if (direct) return direct;

  const apiEnvPath = path.join(resolveRepoRoot(), "apps", "api", ".env");
  return loadEnvFileOnce(apiEnvPath)?.get(key);
}

export type ResolvedDatabaseBackend =
  | { kind: "mongo"; uri: string; dbName: string }
  | { kind: "postgres"; databaseUrl: string }
  | { kind: "none" };

export function resolveDatabaseBackendFromEnv(): ResolvedDatabaseBackend {
  const mongoUri = readSharedEnvFallback("MONGODB_URI");
  if (mongoUri) {
    return {
      kind: "mongo",
      uri: mongoUri,
      dbName: readSharedEnvFallback("MONGODB_DB_NAME") || "satyaki_pdf",
    };
  }

  const databaseUrl = readSharedEnvFallback("DATABASE_URL");
  if (databaseUrl) {
    return { kind: "postgres", databaseUrl };
  }

  return { kind: "none" };
}
