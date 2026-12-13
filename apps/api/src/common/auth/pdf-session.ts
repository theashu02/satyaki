import { createHmac, timingSafeEqual } from "node:crypto";

export interface PdfPrincipal {
  ownerId: string;
  isDevSession: boolean;
}

const SESSION_COOKIE_NAME = "satyaki_session";
const DEV_SESSION_COOKIE_NAME = "satyaki_dev_sid";
const SAFE_OWNER_ID_RE = /^[a-zA-Z0-9._:@-]{2,128}$/;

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

function getSessionSecret(): string | null {
  const raw = process.env.PDF_SESSION_SECRET?.trim();
  return raw && raw.length >= 16 ? raw : null;
}

export function createSignedSessionToken(
  ownerId: string,
  secret: string,
): string {
  if (!SAFE_OWNER_ID_RE.test(ownerId)) {
    throw new Error("Invalid ownerId for signed session token.");
  }
  const sig = createHmac("sha256", secret).update(ownerId).digest("base64url");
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

  const expected = createHmac("sha256", secret)
    .update(ownerId)
    .digest("base64url");
  const actualBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(actualBuf, expectedBuf)) return null;
  return ownerId;
}

export function isDevSessionAllowed(): boolean {
  if (process.env.NODE_ENV === "production") {
    return false;
  }
  return process.env.PDF_DEV_SESSION_ENABLED !== "false";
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
  const cookies = parseCookies(request.headers.get("cookie"));

  if (secret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice("Bearer ".length).trim();
      const verified = verifySignedSessionToken(token, secret);
      if (verified) {
        return { ownerId: verified, isDevSession: false };
      }
      return null;
    }

    const sessionCookie = cookies.get(SESSION_COOKIE_NAME);
    if (sessionCookie) {
      const verified = verifySignedSessionToken(sessionCookie, secret);
      if (verified) {
        return { ownerId: verified, isDevSession: false };
      }
      return null;
    }
  }

  if (!isDevSessionAllowed()) {
    return null;
  }

  const devCookie = cookies.get(DEV_SESSION_COOKIE_NAME);
  if (devCookie && SAFE_OWNER_ID_RE.test(devCookie)) {
    return { ownerId: `dev:${devCookie}`, isDevSession: true };
  }

  const defaultDevUser = process.env.PDF_DEV_USER_ID?.trim() || "dev-local";
  return {
    ownerId: `dev:${defaultDevUser}`,
    isDevSession: true,
  };
}
