import type { Valkey } from "iovalkey";

const incrementWindowScript = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
return count
`;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
}

export async function checkRateLimit(
  client: Valkey,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError("limit must be a positive integer");
  }
  if (!Number.isInteger(windowSeconds) || windowSeconds < 1) {
    throw new RangeError("windowSeconds must be a positive integer");
  }

  const count = Number(
    await client.eval(incrementWindowScript, 1, key, String(windowSeconds)),
  );

  return {
    allowed: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
  };
}
