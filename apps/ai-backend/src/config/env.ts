import { z } from "zod";

const requiredString = z.string().trim().min(1);

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(9000),
  APP_URL: z.string().url().default("http://localhost:3000"),
  LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error", "silent"])
    .default("info"),
  OPENROUTER_API_KEY: z.string().trim().optional(),
  DEFAULT_CHAT_MODEL: requiredString.default("openrouter/free"),
  FAST_MODEL: requiredString.optional(),
  MONGODB_URI: requiredString.optional(),
  MONGODB_DB_NAME: requiredString.default("satyaki"),
  VALKEY_URL: requiredString.optional(),
});

export type Env = z.infer<typeof envSchema>;

export const env = envSchema.parse(Bun.env);

export function requireEnvKey<K extends keyof Env>(key: K) {
  const value = env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}