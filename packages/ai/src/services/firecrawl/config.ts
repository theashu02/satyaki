import { resolvePositiveEnvInt } from "../../common/config/integer.js";

export const FIRECRAWL_DEFAULT_BASE_URL = "https://api.firecrawl.dev";
export const FIRECRAWL_MAX_URLS = 3;
export const FIRECRAWL_DEFAULT_TIMEOUT_MS = 30_000;
export const FIRECRAWL_DEFAULT_MAX_AGE_MS = 300_000;
export const FIRECRAWL_MAX_CHARS_PER_PAGE = 6_000;
export const FIRECRAWL_MAX_CHARS_TOTAL = 12_000;
export const FIRECRAWL_SNIPPET_MAX_CHARS = 320;

export interface FirecrawlConfig {
  readonly apiKey: string;
  readonly baseUrl: string;
  readonly maxAgeMs: number;
  readonly timeoutMs: number;
}

function resolveNonNegativeEnvInt(
  rawValue: string | undefined,
  fallback: number,
): number {
  if (rawValue === undefined || rawValue.trim() === "") return fallback;
  const parsed = Number(rawValue);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

export function resolveFirecrawlConfig(
  env: NodeJS.ProcessEnv = process.env,
): FirecrawlConfig {
  const rawBaseUrl =
    env.FIRECRAWL_BASE_URL?.trim() || FIRECRAWL_DEFAULT_BASE_URL;
  return {
    apiKey: env.FIRECRAWL_API_KEY?.trim() ?? "",
    baseUrl: URL.canParse(rawBaseUrl) ? rawBaseUrl : FIRECRAWL_DEFAULT_BASE_URL,
    maxAgeMs: resolveNonNegativeEnvInt(
      env.FIRECRAWL_MAX_AGE_MS,
      FIRECRAWL_DEFAULT_MAX_AGE_MS,
    ),
    timeoutMs: resolvePositiveEnvInt(
      env.FIRECRAWL_TIMEOUT_MS,
      FIRECRAWL_DEFAULT_TIMEOUT_MS,
    ),
  };
}
