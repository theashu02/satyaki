export function getEnv(key: string): string | undefined;
export function getEnv(key: string, fallback: string): string;
export function getEnv(key: string, fallback?: string): string | undefined {
  return Bun.env[key]?.trim() || fallback;
}

export function requireEnv<const K extends readonly string[]>(
  ...keys: K
): Record<K[number], string> {
  const missing: string[] = [];
  const result = {} as Record<K[number], string>;

  for (const key of keys) {
    const value = Bun.env[key]?.trim();
    if (!value) {
      missing.push(key);
    } else {
      result[key as K[number]] = value;
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}`,
    );
  }

  return result;
}
