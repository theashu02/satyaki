import Parallel, { APIError } from "parallel-web";
import { env, requireEnvKey } from "../config/env";

export const PARALLEL_ORIGIN = "https://api.parallel.ai";

let client: Parallel | null = null;

export function getParallelClient(): Parallel {
  client ??= new Parallel({
    apiKey: requireEnvKey("PARALLEL_API_KEY"),
    timeout: 30_000,
    maxRetries: 1,
  });
  return client;
}

export function warmupParallel(): void {
  if (!env.PARALLEL_API_KEY) return;
  getParallelClient();
  void fetch(PARALLEL_ORIGIN, { method: "HEAD" }).catch(() => {});
}

export function formatParallelError(error: unknown, fallback = "Parallel request failed"): string {
  if (error instanceof APIError) return `${fallback} (HTTP ${error.status ?? "unknown"})`;
  return fallback;
}
