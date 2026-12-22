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
  return process.env[key] ?? Bun.env[key];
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
  const port = Number(readEnv("PORT") ?? "4000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("PORT must be an integer between 1 and 65535");
  }
  return port;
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

export function readOptionalS3Config(): S3StorageConfig | null {
  const endpoint = readEnv("S3_ENDPOINT")?.trim();
  const accessKeyId = readEnv("S3_ACCESS_KEY_ID")?.trim();
  const secretAccessKey = readEnv("S3_SECRET_ACCESS_KEY")?.trim();
  const bucket = readEnv("S3_BUCKET")?.trim();
  const publicUrl = readEnv("S3_PUBLIC_URL")?.trim();

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    return null;
  }

  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    accessKeyId,
    secretAccessKey,
    bucket,
    publicUrl: publicUrl.replace(/\/+$/, ""),
  };
}

/**
 * Validates critical runtime environment variables at server startup
 * so misconfigurations fail fast rather than on the first live request.
 */
export function validateStartupEnv(): void {
  getServerPort();
  parseOptionalHttpUrl("API_PUBLIC_URL", readEnv("API_PUBLIC_URL"));
  parseOptionalHttpUrl(
    "IMAGE_TEMPLATES_CDN_URL",
    readEnv("IMAGE_TEMPLATES_CDN_URL"),
  );

  const s3Vars = [
    ["S3_ENDPOINT", readEnv("S3_ENDPOINT")?.trim()],
    ["S3_ACCESS_KEY_ID", readEnv("S3_ACCESS_KEY_ID")?.trim()],
    ["S3_SECRET_ACCESS_KEY", readEnv("S3_SECRET_ACCESS_KEY")?.trim()],
    ["S3_BUCKET", readEnv("S3_BUCKET")?.trim()],
    ["S3_PUBLIC_URL", readEnv("S3_PUBLIC_URL")?.trim()],
  ] as const;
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
