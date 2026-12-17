import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export interface McpEncryptedPayload {
  v: 1;
  iv: string;
  tag: string;
  ciphertext: string;
}

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const FALLBACK_DEV_SEED = "satyaki-local-dev-mcp-encryption-key-v1";
let warnedFallbackKey = false;

function deriveFallbackKeyMaterial(): Buffer {
  return createHash("sha256").update(FALLBACK_DEV_SEED).digest();
}

function deriveKeyMaterial(secretKey?: string): Buffer {
  const configured = secretKey?.trim() || process.env.MCP_ENCRYPTION_KEY?.trim();
  if (configured) {
    if (/^[0-9a-fA-F]{64}$/.test(configured)) {
      return Buffer.from(configured, "hex");
    }
    return createHash("sha256").update(configured).digest();
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "MCP_ENCRYPTION_KEY must be set in production to encrypt MCP connector credentials.",
    );
  }

  if (!warnedFallbackKey && process.env.NODE_ENV !== "test") {
    warnedFallbackKey = true;
    console.warn(
      "[mcp] MCP_ENCRYPTION_KEY is not set; using local development fallback key.",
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

export function encryptJson<T>(value: T, secretKey?: string): McpEncryptedPayload {
  const key = deriveKeyMaterial(secretKey);
  const iv = randomBytes(IV_BYTES);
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
    // In local development, allow migrating records that were encrypted with the
    // default local dev fallback key before MCP_ENCRYPTION_KEY was added to .env.
    // AES-256-GCM still cryptographically verifies the auth tag so tampered data fails closed.
    const hasConfiguredKey = Boolean(
      secretKey?.trim() || process.env.MCP_ENCRYPTION_KEY?.trim(),
    );
    if (process.env.NODE_ENV !== "production" && hasConfiguredKey) {
      try {
        return {
          value: decryptWithKey<T>(payload, deriveFallbackKeyMaterial()),
          usedDevFallbackKey: true,
        };
      } catch {
        // Fall through to actionable error below.
      }
    }

    throw new Error(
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

const URL_CREDENTIAL_PATTERN =
  /((?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis(?:s)?|amqps?|https?):\/\/)([^:\s/@]+):([^@\s/]+)@/gi;
const BEARER_PATTERN = /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi;
const HEADER_SECRET_PATTERN =
  /((?:authorization|x-api-key|x-figma-token|api-key|apikey)\s*[:=]\s*)([^\s,;]+)/gi;
const QUERY_SECRET_PATTERN =
  /([?&](?:access_token|refresh_token|api_key|apikey|token|code|client_secret)=)([^&\s]+)/gi;
const KNOWN_TOKEN_PREFIX_PATTERN =
  /\b(?:(?:ghp|github_pat|ntn|xoxb|xoxp|lin_api|figd|sk)_|fc-)[A-Za-z0-9_-]{8,}\b/g;

/**
 * Redacts credentials, tokens, database URIs, and auth headers from error/log text.
 */
export function scrubMcpSecret(
  input: string,
  extraSecrets: readonly (string | undefined)[] = [],
): string {
  let result = input
    .replace(URL_CREDENTIAL_PATTERN, "$1[REDACTED]:[REDACTED]@")
    .replace(BEARER_PATTERN, "$1[REDACTED]")
    .replace(HEADER_SECRET_PATTERN, "$1[REDACTED]")
    .replace(QUERY_SECRET_PATTERN, "$1[REDACTED]")
    .replace(KNOWN_TOKEN_PREFIX_PATTERN, "[REDACTED]");

  for (const secret of extraSecrets) {
    const trimmed = secret?.trim();
    if (trimmed && trimmed.length >= 6) {
      result = result.split(trimmed).join("[REDACTED]");
    }
  }
  return result;
}
