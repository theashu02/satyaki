import path from "node:path";

const DEFAULT_CORS_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

export interface S3StorageConfig {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
}

function readEnv(key: string): string | undefined {
  return process.env[key];
}

function parseOptionalHttpUrl(name: string, raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new RangeError(`${name} must be a valid http(s) URL.`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new RangeError(`${name} must use http or https protocol.`);
  }
  return trimmed.replace(/\/+$/, "");
}

export function isProductionEnv(): boolean {
  return readEnv("NODE_ENV") === "production";
}

export function isTestEnv(): boolean {
  return readEnv("NODE_ENV") === "test";
}

export function getValkeyUrl(): string | undefined {
  return readEnv("VALKEY_URL")?.trim() || undefined;
}

function parseBoundedInt(
  name: string,
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const trimmed = raw?.trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new RangeError(`${name} must be an integer between ${min} and ${max}`);
  }
  return parsed;
}

export function getSseMaxSubscribers(): number {
  return parseBoundedInt(
    "SSE_MAX_SUBSCRIBERS",
    readEnv("SSE_MAX_SUBSCRIBERS"),
    1_000,
    1,
    100_000,
  );
}

export interface RateLimitEnvConfig {
  enabled: boolean;
  maxRequests: number;
  windowSeconds: number;
}

export function getRateLimitConfig(): RateLimitEnvConfig {
  const explicit = readEnv("RATE_LIMIT_ENABLED")?.trim().toLowerCase();
  const enabled =
    explicit === "true"
      ? true
      : explicit === "false"
        ? false
        : !isTestEnv();
  return {
    enabled,
    maxRequests: parseBoundedInt(
      "RATE_LIMIT_MAX_REQUESTS",
      readEnv("RATE_LIMIT_MAX_REQUESTS"),
      120,
      1,
      100_000,
    ),
    windowSeconds: parseBoundedInt(
      "RATE_LIMIT_WINDOW_SECONDS",
      readEnv("RATE_LIMIT_WINDOW_SECONDS"),
      60,
      1,
      3_600,
    ),
  };
}

export function getCorsOrigins(): string[] {
  const raw = readEnv("CORS_ORIGIN");
  if (!raw?.trim()) {
    return DEFAULT_CORS_ORIGINS;
  }

  const parsed = raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return parsed.length > 0 ? parsed : DEFAULT_CORS_ORIGINS;
}

export function getServerPort(): number {
  return parseBoundedInt("PORT", readEnv("PORT"), 4000, 1, 65535);
}

export function isMockStreamEnabled(): boolean {
  return readEnv("MOCK_STREAM") === "true";
}

export function getApiPublicUrl(): string | undefined {
  const raw = readEnv("API_PUBLIC_URL")?.trim();
  return raw ? raw.replace(/\/+$/, "") : undefined;
}

export function getSessionSecret(): string | null {
  const raw = readEnv("PDF_SESSION_SECRET")?.trim();
  return raw && raw.length >= 16 ? raw : null;
}

export function isDevSessionAllowed(): boolean {
  if (isProductionEnv()) {
    return false;
  }
  return readEnv("PDF_DEV_SESSION_ENABLED") !== "false";
}

export function getDefaultDevUserId(): string {
  return readEnv("PDF_DEV_USER_ID")?.trim() || "dev-local";
}

export function getImageTemplatesCdnUrl(): string | undefined {
  return readEnv("IMAGE_TEMPLATES_CDN_URL")?.trim() || undefined;
}

export function getLocalImageStorageDir(): string {
  return path.resolve(
    readEnv("LOCAL_IMAGE_STORAGE_DIR")?.trim() ||
      path.join(process.cwd(), ".data", "generated-images"),
  );
}

export function isLocalImageStorageAllowed(): boolean {
  return readEnv("ALLOW_LOCAL_IMAGE_STORAGE") !== "false";
}

const S3_ENV_KEYS = [
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_BUCKET",
  "S3_PUBLIC_URL",
] as const;

function readS3EnvEntries(): readonly (readonly [
  (typeof S3_ENV_KEYS)[number],
  string | undefined,
])[] {
  return S3_ENV_KEYS.map((key) => [key, readEnv(key)?.trim()] as const);
}

export function readOptionalS3Config(): S3StorageConfig | null {
  const entries = readS3EnvEntries();
  if (entries.some(([, value]) => !value)) {
    return null;
  }
  const values = Object.fromEntries(entries) as Record<
    (typeof S3_ENV_KEYS)[number],
    string
  >;
  return {
    endpoint: values.S3_ENDPOINT.replace(/\/+$/, ""),
    accessKeyId: values.S3_ACCESS_KEY_ID,
    secretAccessKey: values.S3_SECRET_ACCESS_KEY,
    bucket: values.S3_BUCKET,
    publicUrl: values.S3_PUBLIC_URL.replace(/\/+$/, ""),
  };
}

/**
 * Validates critical runtime environment variables at server startup
 * so misconfigurations fail fast rather than on the first live request.
 */
export function validateStartupEnv(): void {
  getServerPort();
  getSseMaxSubscribers();
  getRateLimitConfig();
  parseOptionalHttpUrl("API_PUBLIC_URL", readEnv("API_PUBLIC_URL"));
  parseOptionalHttpUrl(
    "IMAGE_TEMPLATES_CDN_URL",
    readEnv("IMAGE_TEMPLATES_CDN_URL"),
  );

  const s3Vars = readS3EnvEntries();
  const setS3Count = s3Vars.filter(([, value]) => Boolean(value)).length;
  if (setS3Count > 0 && setS3Count < s3Vars.length) {
    const missing = s3Vars
      .filter(([, value]) => !value)
      .map(([key]) => key)
      .join(", ");
    throw new RangeError(
      `Incomplete S3 configuration. Missing environment variable(s): ${missing}`,
    );
  }
  if (setS3Count === s3Vars.length) {
    parseOptionalHttpUrl("S3_ENDPOINT", readEnv("S3_ENDPOINT"));
    parseOptionalHttpUrl("S3_PUBLIC_URL", readEnv("S3_PUBLIC_URL"));
  }
}
