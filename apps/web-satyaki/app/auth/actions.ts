"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import {
  callbackUrlSchema,
  emailSchema,
  extractClientIp,
  mapAuthErrorMessage,
} from "@/lib/authSecurity";
import { createRateLimiter } from "@/lib/rateLimit";
import { getCurrentSession } from "@/lib/authSession";

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const signInLimiter = createRateLimiter({
  prefix: "auth-signin",
  maxRequests: 15,
  windowMs: RATE_LIMIT_WINDOW_MS,
});

const magicLinkEmailLimiter = createRateLimiter({
  prefix: "auth-magic-email",
  maxRequests: 5,
  windowMs: RATE_LIMIT_WINDOW_MS,
});

const magicLinkFormSchema = z.object({
  email: emailSchema,
  callbackUrl: callbackUrlSchema,
});

export type MagicLinkActionResult = { ok: true; email: string } | { ok: false; error: string };

const authError = (code: string): MagicLinkActionResult => ({
  ok: false,
  error: mapAuthErrorMessage(code) ?? "Authentication failed. Please try again.",
});

export async function signInWithGoogleAction(formData: FormData) {
  const { allowed } = await signInLimiter(extractClientIp(await headers()));
  if (!allowed) redirect("/auth/login?error=RateLimited");

  const redirectTo = callbackUrlSchema.parse(formData.get("callbackUrl"));

  try {
    await signIn("google", { redirectTo });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(`/auth/login?error=${encodeURIComponent(error.type)}`);
    }
    throw error;
  }
}

export async function signInWithMagicLinkAction(
  formData: FormData,
): Promise<MagicLinkActionResult> {
  const ip = extractClientIp(await headers());
  if (!(await signInLimiter(ip)).allowed) return authError("RateLimited");

  const parsed = magicLinkFormSchema.safeParse({
    email: formData.get("email"),
    callbackUrl: formData.get("callbackUrl"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please enter a valid email address.",
    };
  }

  const { email, callbackUrl: redirectTo } = parsed.data;
  if (!(await magicLinkEmailLimiter(email)).allowed) return authError("RateLimited");

  try {
    const redirectUrl = await signIn("nodemailer", { email, redirectTo, redirect: false });
    if (typeof redirectUrl === "string") {
      const errorCode = new URL(redirectUrl, "http://localhost").searchParams.get("error");
      if (errorCode) return authError(errorCode);
    }
    return { ok: true, email };
  } catch (error) {
    return authError(error instanceof AuthError ? error.type : "EmailSignin");
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/auth/login" });
}

export interface CurrentUserSummary {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
}

export async function getCurrentUserAction(): Promise<CurrentUserSummary | null> {
  const session = await getCurrentSession();
  if (!session) return null;
  return {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email,
    image: session.user.image ?? null,
  };
}
