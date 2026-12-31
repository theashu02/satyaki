import { z } from "zod";

export const DEFAULT_AUTH_REDIRECT = "/dashboard";
export const NO_STORE_CACHE_CONTROL = "private, no-store, max-age=0";

const SESSION_COOKIE_NAMES = ["__Secure-authjs.session-token", "authjs.session-token"];
const AUTH_PATH_PREFIXES = ["/auth/login", "/auth/signup", "/api/auth"];
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const DEFAULT_ERROR_MESSAGE = "Authentication failed. Please try again.";

const AUTH_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  AccessDenied: "Sign-in was cancelled or your Google email address is not verified.",
  OAuthAccountNotLinked:
    "An account with this email already exists using a different sign-in method.",
  Verification: "This sign-in link has expired or has already been used. Please request a new one.",
  EmailSignin: "Unable to send the sign-in email. Please check your address and try again.",
  Configuration: "Authentication service is temporarily unavailable. Please contact support.",
  RateLimited: "Too many authentication attempts. Please wait and try again.",
};

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("Please enter a valid email address."));

export const callbackUrlSchema = z
  .unknown()
  .transform((value) => sanitizeRelativeCallbackUrl(typeof value === "string" ? value : null));

export function hasSessionCookie(cookies: {
  get(name: string): { value: string } | undefined;
}): boolean {
  return SESSION_COOKIE_NAMES.some((name) => Boolean(cookies.get(name)?.value));
}

export function sanitizeRelativeCallbackUrl(
  rawUrl: string | null | undefined,
  fallback = DEFAULT_AUTH_REDIRECT,
): string {
  if (!rawUrl?.startsWith("/") || CONTROL_CHARS_RE.test(rawUrl)) return fallback;

  try {
    const url = new URL(rawUrl, "http://localhost");
    const isAuthPath = AUTH_PATH_PREFIXES.some(
      (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`),
    );
    if (url.origin !== "http://localhost" || isAuthPath) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function mapAuthErrorMessage(errorCode: string | null | undefined): string | null {
  if (!errorCode) return null;
  return AUTH_ERROR_MESSAGES[errorCode] ?? DEFAULT_ERROR_MESSAGE;
}

export function extractClientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
