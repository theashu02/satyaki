import { createCipheriv, createDecipheriv } from "node:crypto";
import { getConfiguredEncryptionKey, getRuntimeEnv } from "./config.js";
import { McpConfigurationError } from "./errors.js";
import { mcpLogger } from "./logger.js";
import type { McpEncryptedPayload } from "./types.js";

export { scrubMcpSecret } from "./redact.js";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const FALLBACK_DEV_SEED = "satyaki-local-dev-mcp-encryption-key-v1";
const MAX_CACHED_KEYS = 8;

const derivedKeyCache = new Map<string, Buffer>();
let fallbackKeyMaterial: Buffer | null = null;
let warnedFallbackKey = false;

export function randomBytesWeb(length: number): Buffer {
  const buf = Buffer.allocUnsafe(length);
  crypto.getRandomValues(buf);
  return buf;
}

export function sha256Hex(input: string): string {
  return new Bun.CryptoHasher("sha256").update(input).digest("hex");
}

function sha256Buffer(input: string): Buffer {
  return Buffer.from(new Bun.CryptoHasher("sha256").update(input).digest());
}

function deriveFallbackKeyMaterial(): Buffer {
  fallbackKeyMaterial ??= sha256Buffer(FALLBACK_DEV_SEED);
  return fallbackKeyMaterial;
}

function deriveKeyMaterial(secretKey?: string): Buffer {
  const configured = getConfiguredEncryptionKey(secretKey);
  if (configured) {
    const cached = derivedKeyCache.get(configured);
    if (cached) return cached;

    const derived = /^[0-9a-fA-F]{64}$/.test(configured)
      ? Buffer.from(configured, "hex")
      : sha256Buffer(configured);

    if (derivedKeyCache.size >= MAX_CACHED_KEYS) {
      const oldest = derivedKeyCache.keys().next().value;
      if (oldest) derivedKeyCache.delete(oldest);
    }
    derivedKeyCache.set(configured, derived);
    return derived;
  }

  const runtime = getRuntimeEnv();
  if (runtime.isProduction) {
    throw new McpConfigurationError(
      "MCP_ENCRYPTION_KEY must be set in production to encrypt MCP connector credentials.",
    );
  }

  if (!warnedFallbackKey) {
    warnedFallbackKey = true;
    mcpLogger.warn(
      "MCP_ENCRYPTION_KEY is not set; using local development fallback key.",
    );
  }
  return deriveFallbackKeyMaterial();
}

function decryptWithKey<T>(payload: McpEncryptedPayload, key: Buffer): T {
  const iv = Buffer.from(payload.iv, "base64");
  const tag = Buffer.from(payload.tag, "base64");
  const ciphertext = Buffer.from(payload.ciphertext, "base64");
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString("utf8")) as T;
}

export function encryptJson<T>(
  value: T,
  secretKey?: string,
): McpEncryptedPayload {
  const key = deriveKeyMaterial(secretKey);
  const iv = randomBytesWeb(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
  };
}

export function decryptJsonWithKeyStatus<T>(
  payload: McpEncryptedPayload,
  secretKey?: string,
): { value: T; usedDevFallbackKey: boolean } {
  const primaryKey = deriveKeyMaterial(secretKey);
  try {
    return {
      value: decryptWithKey<T>(payload, primaryKey),
      usedDevFallbackKey: false,
    };
  } catch (primaryError) {
    const runtime = getRuntimeEnv();
    const hasConfiguredKey = Boolean(getConfiguredEncryptionKey(secretKey));
    if (!runtime.isProduction && hasConfiguredKey) {
      try {
        return {
          value: decryptWithKey<T>(payload, deriveFallbackKeyMaterial()),
          usedDevFallbackKey: true,
        };
      } catch {
        // Fall through to structured error below.
      }
    }

    throw new McpConfigurationError(
      "Unable to decrypt stored MCP credentials (MCP_ENCRYPTION_KEY changed or payload is invalid). Re-save credentials for this connector in Settings.",
      { cause: primaryError },
    );
  }
}

export function decryptJson<T>(
  payload: McpEncryptedPayload,
  secretKey?: string,
): T {
  return decryptJsonWithKeyStatus<T>(payload, secretKey).value;
}
