import "server-only";

import type { RateLimitResult } from "@/lib/authSecurity";
import { getRedisUrl } from "@/lib/env";

const ALLOW_RESULT: RateLimitResult = { allowed: true, retryAfterSeconds: 0 };

interface RedisSender {
  connected?: boolean;
  connect?: () => Promise<void>;
  send(command: string, args: string[]): Promise<unknown>;
}

const FIXED_WINDOW_SCRIPT = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
if ttl < 0 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { current, ttl }
`.trim();

const REDIS_COMMAND_TIMEOUT_MS = 1_500;

const globalForRedis = globalThis as typeof globalThis & {
  __satyakiRedis?: RedisSender | null;
  __satyakiRedisConnect?: Promise<void> | null;
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error("Redis rate-limit timeout")), ms);
    promise.then(resolve, reject);
  }).finally(() => {
    clearTimeout(timer);
  });
}

function getBunRedisClient(): RedisSender | null {
  if (globalForRedis.__satyakiRedis !== undefined) {
    return globalForRedis.__satyakiRedis;
  }

  const url = getRedisUrl();
  const BunRedis = (globalThis as { Bun?: { RedisClient?: typeof Bun.RedisClient } }).Bun
    ?.RedisClient;

  if (!url || !BunRedis) {
    globalForRedis.__satyakiRedis = null;
    return null;
  }

  const client = new BunRedis(url, {
    connectionTimeout: 3_000,
    autoReconnect: true,
    maxRetries: 1,
  });

  client.onclose = (error) => {
    if (error) {
      console.warn("[rate-limit] Redis disconnected:", error.message);
    }
  };

  globalForRedis.__satyakiRedis = client;
  return client;
}

async function ensureConnected(client: RedisSender) {
  if (client.connected !== false || !client.connect) return;
  if (!globalForRedis.__satyakiRedisConnect) {
    const pending = client.connect().finally(() => {
      globalForRedis.__satyakiRedisConnect = null;
    });
    pending.catch(() => {});
    globalForRedis.__satyakiRedisConnect = pending;
  }
  await globalForRedis.__satyakiRedisConnect;
}

export function createRateLimiter({
  prefix,
  maxRequests,
  windowMs,
  redisClient,
}: {
  prefix: string;
  maxRequests: number;
  windowMs: number;
  redisClient?: RedisSender | null;
}) {
  const windowMsArg = String(windowMs);

  return async function check(key: string): Promise<RateLimitResult> {
    const client = redisClient !== undefined ? redisClient : getBunRedisClient();
    if (!client) return ALLOW_RESULT;

    try {
      const result = await withTimeout(
        (async () => {
          await ensureConnected(client);
          return client.send("EVAL", [
            FIXED_WINDOW_SCRIPT,
            "1",
            `rl:${prefix}:${key}`,
            windowMsArg,
          ]);
        })(),
        REDIS_COMMAND_TIMEOUT_MS,
      );

      if (!Array.isArray(result) || result.length < 2) {
        return ALLOW_RESULT;
      }

      const count = Number(result[0]);
      const ttlMs = Number(result[1]);
      return {
        allowed: count <= maxRequests,
        retryAfterSeconds: Math.max(1, Math.ceil((ttlMs > 0 ? ttlMs : windowMs) / 1000)),
      };
    } catch {
      return ALLOW_RESULT;
    }
  };
}
