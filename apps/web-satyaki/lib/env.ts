import "server-only";

const DAY_SECONDS = 24 * 60 * 60;

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function seconds(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Invalid environment variable ${name}: expected positive integer seconds`);
  }
  return value;
}

export function getDatabaseUrl(): string {
  const url = required("DATABASE_URL");
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error("Invalid DATABASE_URL: must start with postgres:// or postgresql://");
  }
  return url;
}

export function getRedisUrl(): string | null {
  const url = (process.env.REDIS_URL ?? process.env.VALKEY_URL)?.trim();
  if (!url) return null;
  if (!/^rediss?:\/\//.test(url)) {
    throw new Error("Invalid REDIS_URL: must start with redis:// or rediss://");
  }
  return url;
}

/** Validates Auth.js variables (read by Auth.js itself) and returns the session policy. */
export function getAuthEnv() {
  const secret = required("AUTH_SECRET");
  required("AUTH_GOOGLE_ID");
  required("AUTH_GOOGLE_SECRET");

  if (process.env.NODE_ENV === "production" && secret.length < 32) {
    throw new Error("Invalid AUTH_SECRET: must be at least 32 characters in production");
  }

  const sessionMaxAge = seconds("AUTH_SESSION_MAX_AGE", 30 * DAY_SECONDS);
  const sessionUpdateAge = Math.min(seconds("AUTH_SESSION_UPDATE_AGE", DAY_SECONDS), sessionMaxAge);
  return { sessionMaxAge, sessionUpdateAge };
}
