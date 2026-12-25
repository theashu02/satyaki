import { Elysia } from "elysia";
import { checkRateLimit, type RateLimitResult } from "@satyaki/cache";
import { AppError, getErrorMessage } from "../common/errors/app-error.js";
import { logger } from "../common/logging/logger.js";
import { getRateLimitConfig } from "../config/env.js";

const MAX_LOCAL_RATE_LIMIT_KEYS = 10_000;
const SKIP_PATHS = new Set(["/api/health", "/api/ready"]);

export type RateLimitClient = Parameters<typeof checkRateLimit>[0];

export interface RateLimitPluginOptions {
  enabled?: boolean;
  maxRequests?: number;
  windowSeconds?: number;
  client?: RateLimitClient | null;
  keyPrefix?: string;
}

interface LocalWindowBucket {
  count: number;
  resetAt: number;
}

/**
 * O(1) amortized bounded fixed-window limiter.
 * Because `windowSeconds` is fixed per instance and expired keys are deleted
 * before re-insertion, `Map` iteration order stays monotonic in `resetAt`.
 */
function createBoundedMemoryRateLimiter(maxEntries = MAX_LOCAL_RATE_LIMIT_KEYS) {
  const buckets = new Map<string, LocalWindowBucket>();

  return (
    key: string,
    limit: number,
    windowSeconds: number,
  ): RateLimitResult => {
    const now = Date.now();
    const existing = buckets.get(key);
    if (existing) {
      if (existing.resetAt > now) {
        existing.count += 1;
        return {
          allowed: existing.count <= limit,
          limit,
          remaining: Math.max(0, limit - existing.count),
        };
      }
      // Remove stale entry so re-insertion moves it to the Map tail.
      buckets.delete(key);
    }

    // Evict expired entries from the head only (O(1) amortized).
    for (const [entryKey, bucket] of buckets.entries()) {
      if (bucket.resetAt > now) break;
      buckets.delete(entryKey);
    }
    if (buckets.size >= maxEntries) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }

    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1_000 });
    return {
      allowed: 1 <= limit,
      limit,
      remaining: Math.max(0, limit - 1),
    };
  };
}

function extractClientIdentity(request: Request): string {
  const authHeader = request.headers.get("authorization")?.trim();
  if (authHeader) {
    const digest = new Bun.CryptoHasher("sha256")
      .update(authHeader)
      .digest("hex")
      .slice(0, 16);
    return `auth:${digest}`;
  }

  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp =
    forwarded ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  return `ip:${realIp}`;
}

/**
 * Distributed Valkey-backed fixed-window rate limiter with bounded in-memory
 * local fallback and fail-open behavior on transient cache failures.
 */
export function createRateLimitPlugin(options?: RateLimitPluginOptions) {
  const envDefaults = getRateLimitConfig();
  const enabled = options?.enabled ?? envDefaults.enabled;
  const maxRequests = options?.maxRequests ?? envDefaults.maxRequests;
  const windowSeconds = options?.windowSeconds ?? envDefaults.windowSeconds;
  const keyPrefix = options?.keyPrefix ?? "satyaki:rl:";
  const client = options?.client ?? null;
  const checkLocal = createBoundedMemoryRateLimiter();

  return new Elysia({
    name: "plugin:rate-limit",
    seed: `${enabled}:${maxRequests}:${windowSeconds}:${keyPrefix}:${Boolean(client)}`,
  }).onBeforeHandle({ as: "global" }, async ({ request, path, set }) => {
    if (!enabled || request.method === "OPTIONS" || SKIP_PATHS.has(path)) {
      return;
    }

    const identity = extractClientIdentity(request);
    const key = `${keyPrefix}${identity}`;

    let result: RateLimitResult;
    if (client) {
      try {
        result = await checkRateLimit(client, key, maxRequests, windowSeconds);
      } catch (error) {
        logger.warn("Distributed rate limit check failed; failing open", {
          error: getErrorMessage(error),
        });
        return;
      }
    } else {
      result = checkLocal(key, maxRequests, windowSeconds);
    }

    set.headers["x-ratelimit-limit"] = String(result.limit);
    set.headers["x-ratelimit-remaining"] = String(result.remaining);

    if (!result.allowed) {
      set.headers["retry-after"] = String(windowSeconds);
      throw new AppError(
        429,
        "RATE_LIMIT_EXCEEDED",
        "Too many requests. Please retry shortly.",
        { details: { retryAfterSeconds: windowSeconds } },
      );
    }
  });
}
