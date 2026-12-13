export interface PdfWorkerRuntimeConfig {
  concurrency: number;
  leaseMs: number;
}

export function resolvePdfWorkerRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): PdfWorkerRuntimeConfig {
  return {
    concurrency: Number(env.PDF_WORKER_CONCURRENCY ?? "2"),
    leaseMs: Number(env.PDF_WORKER_LEASE_MS ?? "30000"),
  };
}
