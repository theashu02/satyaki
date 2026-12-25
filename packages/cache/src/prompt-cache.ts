import type { Valkey } from "iovalkey";

export async function getPromptCache<T>(
  client: Valkey,
  key: string,
): Promise<T | undefined> {
  const value = await client.get(key);
  if (value === null) return undefined;
  try {
    return JSON.parse(value) as T;
  } catch {
    return undefined;
  }
}

export async function setPromptCache(
  client: Valkey,
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<void> {
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1) {
    throw new RangeError("ttlSeconds must be a positive integer");
  }

  await client.set(key, JSON.stringify(value), "EX", ttlSeconds);
}
