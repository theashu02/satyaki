import "server-only";
import { z } from "zod";

const DAY_SECONDS = 24 * 60 * 60;
const isProd = process.env.NODE_ENV === "production";

const nonEmpty = z.string().trim().min(1);
const envInt = (fallback: number) =>
  z
    .preprocess((val) => (val === "" ? undefined : val), z.coerce.number().int().positive())
    .default(fallback);

const databaseUrlSchema = nonEmpty.regex(
  /^postgres(ql)?:\/\//,
  "DATABASE_URL must start with postgres:// or postgresql://",
);

const redisUrlSchema = nonEmpty.regex(
  /^rediss?:\/\//,
  "REDIS_URL must start with redis:// or rediss://",
);

const authEnvSchema = z.object({
  AUTH_SECRET: isProd
    ? nonEmpty.min(32, "AUTH_SECRET must be at least 32 characters in production")
    : nonEmpty,
  AUTH_GOOGLE_ID: nonEmpty,
  AUTH_GOOGLE_SECRET: nonEmpty,
  AUTH_SESSION_MAX_AGE: envInt(30 * DAY_SECONDS),
  AUTH_SESSION_UPDATE_AGE: envInt(DAY_SECONDS),
});

const smtpEnvSchema = z.object({
  SMTP_HOST: nonEmpty,
  SMTP_PORT: envInt(587),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  SMTP_USER: nonEmpty,
  SMTP_PASS: nonEmpty,
  SMTP_FROM: nonEmpty.optional(),
});

export function getDatabaseUrl(): string {
  return databaseUrlSchema.parse(process.env.DATABASE_URL);
}

export function getRedisUrl(): string | null {
  const raw = (process.env.REDIS_URL ?? process.env.VALKEY_URL)?.trim();
  return raw ? redisUrlSchema.parse(raw) : null;
}

export function getAuthEnv() {
  const { AUTH_SESSION_MAX_AGE, AUTH_SESSION_UPDATE_AGE } = authEnvSchema.parse(process.env);
  return {
    sessionMaxAge: AUTH_SESSION_MAX_AGE,
    sessionUpdateAge: Math.min(AUTH_SESSION_UPDATE_AGE, AUTH_SESSION_MAX_AGE),
  };
}

export function getSmtpEnv() {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM } = smtpEnvSchema.parse(process.env);

  return {
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE ?? SMTP_PORT === 465,
    user: SMTP_USER,
    pass: SMTP_PASS,
    from: SMTP_FROM ?? `Satyaki <${SMTP_USER}>`,
  };
}
