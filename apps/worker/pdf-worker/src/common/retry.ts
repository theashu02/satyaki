export function computeBackoffMs(attempt: number): number {
  const base = Math.min(30_000, 1_000 * Math.pow(2, Math.max(0, attempt - 1)));
  const jitter = Math.floor(Math.random() * 500);
  return base + jitter;
}
