import { timingSafeEqual } from "node:crypto";
import {
  getDefaultDevUserId,
  getSessionSecret,
  isDevSessionAllowed,
} from "../../config/env.js";

export { isDevSessionAllowed } from "../../config/env.js";

export interface PdfPrincipal {
  ownerId: string;
  isDevSession: boolean;
}

const SESSION_COOKIE_NAME = "satyaki_session";
const DEV_SESSION_COOKIE_NAME = "satyaki_dev_sid";
const SAFE_OWNER_ID_RE = /^[a-zA-Z0-9._:@-]{2,128}$/;
const utf8Encoder = new TextEncoder();

function computeHmacBase64Url(ownerId: string, secret: string): string {
  return new Bun.CryptoHasher("sha256", secret)
    .update(ownerId)
    .digest("base64url");
}

function parseCookies(header: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!header) return map;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key && val) {
      try {
        map.set(key, decodeURIComponent(val));
      } catch {
        map.set(key, val);
      }
    }
  }
  return map;
}

export function createSignedSessionToken(
  ownerId: string,
  secret: string,
): string {
  if (!SAFE_OWNER_ID_RE.test(ownerId)) {
    throw new Error("Invalid ownerId for signed session token.");
  }
  const sig = computeHmacBase64Url(ownerId, secret);
  return `${ownerId}.${sig}`;
}

export function verifySignedSessionToken(
  token: string,
  secret: string,
): string | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const ownerId = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!SAFE_OWNER_ID_RE.test(ownerId) || !sig) return null;

  const expected = computeHmacBase64Url(ownerId, secret);
  const actualBuf = utf8Encoder.encode(sig);
  const expectedBuf = utf8Encoder.encode(expected);
  if (actualBuf.byteLength !== expectedBuf.byteLength) return null;
  if (!timingSafeEqual(actualBuf, expectedBuf)) return null;
  return ownerId;
}

/**
 * Resolves the authenticated principal strictly from trusted server context
 * (signed session cookie or signed Bearer token). Never reads `userId` from
 * client request bodies or query strings.
 *
 * When full login is pending in non-production environments, falls back to an
 * isolated development session (strictly disabled in production).
 */
export function resolvePdfPrincipal(
  request: Request,
  options?: { sessionSecret?: string | null },
): PdfPrincipal | null {
  const secret =
    options?.sessionSecret !== undefined
      ? options.sessionSecret
      : getSessionSecret();

  // Check Bearer token first to avoid parsing cookies on API-key/token requests.
  if (secret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice("Bearer ".length).trim();
      const verified = verifySignedSessionToken(token, secret);
      return verified ? { ownerId: verified, isDevSession: false } : null;
    }
  }

  const cookies = parseCookies(request.headers.get("cookie"));
  if (secret) {
    const sessionCookie = cookies.get(SESSION_COOKIE_NAME);
    if (sessionCookie) {
      const verified = verifySignedSessionToken(sessionCookie, secret);
      return verified ? { ownerId: verified, isDevSession: false } : null;
    }
  }

  if (!isDevSessionAllowed()) {
    return null;
  }

  const devCookie = cookies.get(DEV_SESSION_COOKIE_NAME);
  if (devCookie && SAFE_OWNER_ID_RE.test(devCookie)) {
    return { ownerId: `dev:${devCookie}`, isDevSession: true };
  }

  return {
    ownerId: `dev:${getDefaultDevUserId()}`,
    isDevSession: true,
  };
}
