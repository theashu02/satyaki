import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Resolves the monorepo root when invoked from `apps/api`.
 */
export function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (cwd.endsWith(path.join("apps", "api"))) {
    return path.resolve(cwd, "..", "..");
  }
  return cwd;
}

/**
 * Reads an environment variable from `process.env` with an `apps/api/.env` fallback
 * for local monorepo tooling.
 */
export function readSharedEnvFallback(key: string): string | undefined {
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
