import { z } from "zod";
import { env } from "../config/env";
import { getValkey } from "../db";

const WHITESPACE_RE = /\s+/g;
const inFlightCache = new Map<string, Promise<unknown>>();

export class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

export const baseSourceSchema = z.object({
  title: z.string(),
  url: z.string(),
  snippet: z.string(),
});

export function createSearchOutputSchema<S extends z.ZodTypeAny>(itemSchema: S) {
  return z.object({
    results: z.array(itemSchema),
    error: z.string().optional(),
  });
}

export function clampLimit(value: number | undefined, fallback: number, max: number): number {
  const n = value ?? fallback;
  return Math.max(1, Math.min(Math.trunc(n), max));
}

export function resolvePrefixedTag<T extends string>(
  rawId: string | undefined,
  map: Readonly<Record<string, T>>,
  fallback: T,
): T {
  if (!rawId) return fallback;
  const idx = rawId.indexOf(":");
  if (idx <= 0) return fallback;
  return map[rawId.slice(0, idx).toLowerCase()] ?? fallback;
}

export function takeTrimmedStrings(
  items: ReadonlyArray<string> | undefined | null,
  maxItems: number,
): string[] {
  if (!items?.length || maxItems <= 0) return [];
  const out: string[] = [];
  for (let i = 0; i < items.length && out.length < maxItems; i++) {
    const trimmed = items[i]?.trim();
    if (trimmed) out.push(trimmed);
  }
  return out;
}

export async function runSearchToolSafely<T>(
  run: () => Promise<T[]>,
  formatError: (error: unknown) => string,
  signal?: AbortSignal,
): Promise<{ results: T[]; error?: string }> {
  if (signal?.aborted) throw signal.reason ?? new Error("Aborted");
  try {
    return { results: await run() };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { results: [], error: formatError(error) };
  }
}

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

  const existing = inFlightCache.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const task = (async () => {
    const result = await compute();
    if (env.VALKEY_URL && ttlSeconds > 0 && shouldCache(result)) {
      void getValkey()
        .set(key, JSON.stringify(result), "EX", Math.floor(ttlSeconds))
        .catch(() => {});
    }
    return result;
  })();

  inFlightCache.set(key, task);
  try {
    return await task;
  } finally {
    inFlightCache.delete(key);
  }
}

export function compactText(text: string | undefined | null, maxChars: number): string {
  if (!text || maxChars <= 0) return "";
  const windowLimit = maxChars * 2 + 64;
  const slice = text.length > windowLimit ? text.slice(0, windowLimit) : text;
  return slice.replace(WHITESPACE_RE, " ").trim().slice(0, maxChars);
}

export function compactExcerpts(chunks: readonly string[], maxChars: number): string {
  if (!chunks.length || maxChars <= 0) return "";
  if (chunks.length === 1) return compactText(chunks[0], maxChars);

  const windowLimit = maxChars * 2 + 64;
  const parts: string[] = [];
  let len = 0;
  for (let i = 0; i < chunks.length && len < windowLimit; i++) {
    const chunk = chunks[i];
    if (!chunk) continue;
    parts.push(chunk);
    len += chunk.length + 5;
  }
  return compactText(parts.join(" ... "), maxChars);
}

export function dedupeByUrl<T extends { url: string }>(
  items: Iterable<T>,
  limit = Infinity,
): T[] {
  if (limit <= 0) return [];
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const item of items) {
    const url = item.url.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    unique.push(item);
    if (unique.length >= limit) break;
  }
  return unique;
}
