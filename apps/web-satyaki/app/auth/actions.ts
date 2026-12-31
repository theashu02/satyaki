"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { extractClientIp, sanitizeRelativeCallbackUrl } from "@/lib/authSecurity";
import { createRateLimiter } from "@/lib/rateLimit";

const signInLimiter = createRateLimiter({
  prefix: "auth-signin",
  maxRequests: 15,
  windowMs: 15 * 60 * 1000,
});

export async function signInWithGoogleAction(formData: FormData) {
  const { allowed } = await signInLimiter(extractClientIp(await headers()));
  if (!allowed) {
    redirect("/auth/login?error=RateLimited");
  }

  const callbackUrl = formData.get("callbackUrl");
  const redirectTo = sanitizeRelativeCallbackUrl(
    typeof callbackUrl === "string" ? callbackUrl : null,
  );

  try {
    await signIn("google", { redirectTo });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(`/auth/login?error=${encodeURIComponent(error.type)}`);
    }
    throw error;
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/auth/login" });
}
