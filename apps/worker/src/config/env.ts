const DEFAULT_CONCURRENCY = 3;
const MAX_CONCURRENCY = 64;

function readEnv(key: string): string | undefined {
  return process.env[key]?.trim() || Bun.env[key]?.trim();
}

export interface WorkerEnvConfig {
  valkeyUrl: string;
  pageIndexApiKey: string;
  concurrency: number;
}

export function getWorkerConcurrency(): number {
  const raw = readEnv("KB_WORKER_CONCURRENCY");
  if (!raw) return DEFAULT_CONCURRENCY;
  const parsed = Number(raw);
  if (
    !Number.isInteger(parsed) ||
    parsed < 1 ||
    parsed > MAX_CONCURRENCY
  ) {
    throw new RangeError(
      `KB_WORKER_CONCURRENCY must be an integer between 1 and ${MAX_CONCURRENCY}`,
    );
  }
  return parsed;
}

export function readWorkerEnv(): WorkerEnvConfig {
  const valkeyUrl = readEnv("VALKEY_URL");
  if (!valkeyUrl) {
    throw new Error("Missing VALKEY_URL in environment.");
  }
  const pageIndexApiKey = readEnv("PAGEINDEX_API_KEY");
  if (!pageIndexApiKey) {
    throw new Error("Missing PAGEINDEX_API_KEY in environment.");
  }
  return {
    valkeyUrl,
    pageIndexApiKey,
    concurrency: getWorkerConcurrency(),
  };
}
