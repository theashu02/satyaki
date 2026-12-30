import { z } from "zod";

const requiredString = z.string().trim().min(1);

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(9000),
  APP_URL: z.string().url().default("http://localhost:3000"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
  OPENROUTER_API_KEY: z.string().trim().optional(),
  DEFAULT_CHAT_MODEL: requiredString.default("openrouter/free"),
  FAST_MODEL: requiredString.optional(),
  MONGODB_URI: requiredString.optional(),
  MONGODB_DB_NAME: requiredString.default("satyaki"),
  VALKEY_URL: requiredString.optional(),
  PARALLEL_API_KEY: requiredString.optional(),
  WEB_SEARCH_MAX_RESULTS: z.coerce.number().int().min(1).max(20).default(8),
  WEB_SEARCH_MAX_CHARS_TOTAL: z.coerce.number().int().positive().default(3000),
  WEB_SEARCH_MAX_CHARS_PER_RESULT: z.coerce.number().int().positive().default(600),
  FIRECRAWL_API_KEY: requiredString.optional(),
  FIRECRAWL_BASE_URL: z.string().url().default("https://api.firecrawl.dev"),
  FIRECRAWL_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  CLOUDFLARE_ACCOUNT_ID: requiredString.optional(),
  CLOUDFLARE_API_TOKEN: requiredString.optional(),
  CLOUDFLARE_FLUX_MODEL: requiredString.default("@cf/black-forest-labs/flux-2-klein-4b"),
  S3_ENDPOINT: z.string().url().optional(),
  S3_ACCESS_KEY_ID: requiredString.optional(),
  S3_SECRET_ACCESS_KEY: requiredString.optional(),
  S3_BUCKET: requiredString.optional(),
  S3_PUBLIC_URL: z.string().url().optional(),
});

export type Env = z.infer<typeof envSchema>;

export const env = envSchema.parse(Bun.env);

export function requireEnvKey<K extends keyof Env>(key: K) {
  const value = env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}
