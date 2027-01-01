import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  DEFAULT_AUTH_REDIRECT,
  hasSessionCookie,
  sanitizeRelativeCallbackUrl,
} from "@/lib/authSecurity";

/**
 * Request-memoized database session lookup. Reading cookies() first defers the work to
 * request time (required by Cache Components) and skips the database for anonymous visitors.
 */
export const getCurrentSession = cache(async () => {
  if (!hasSessionCookie(await cookies())) return null;
  await io();
  return auth();
});

export async function requireAuth(callbackPath = DEFAULT_AUTH_REDIRECT) {
  const session = await getCurrentSession();
  if (!session) {
    const callbackUrl = sanitizeRelativeCallbackUrl(callbackPath);
    redirect(`/auth/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  return session;
}

export async function redirectIfAuthenticated(rawCallbackUrl?: string | null) {
  if (await getCurrentSession()) {
    redirect(sanitizeRelativeCallbackUrl(rawCallbackUrl));
  }
}
