import { env } from "../config/env";
import { getValkey } from "../db";

const WHITESPACE_RE = /\s+/g;

export function hashCacheKey(prefix: string, payload: unknown): string {
  const hash = new Bun.CryptoHasher("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 24);
  return `${prefix}:${hash}`;
}

export async function withCache<T>(
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>,
  shouldCache: (value: T) => boolean = Boolean,
): Promise<T> {
  if (env.VALKEY_URL) {
    try {
      const raw = await getValkey().get(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      // Fall through to live computation on cache read errors
    }
  }

  const result = await compute();

  if (env.VALKEY_URL && ttlSeconds > 0 && shouldCache(result)) {
    void getValkey()
      .set(key, JSON.stringify(result), "EX", Math.floor(ttlSeconds))
      .catch(() => {});
  }

  return result;
}

export function compactExcerpts(chunks: readonly string[], maxChars: number): string {
  return chunks.join(" ... ").replace(WHITESPACE_RE, " ").trim().slice(0, maxChars);
}

export function dedupeByUrl<T extends { url: string }>(items: Iterable<T>): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const item of items) {
    const url = item.url.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    unique.push(item);
  }
  return unique;
}
