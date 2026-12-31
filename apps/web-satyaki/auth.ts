import "server-only";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth from "next-auth";
import type { Adapter } from "next-auth/adapters";
import Google from "next-auth/providers/google";
import { getDb, purgeExpiredSessions } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";
import { getAuthEnv } from "@/lib/env";

export function createAuthAdapter(base: Adapter): Adapter {
  return {
    ...base,
    linkAccount: ({ userId, type, provider, providerAccountId, scope }) =>
      base.linkAccount!({ userId, type, provider, providerAccountId, scope }),
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const { sessionMaxAge, sessionUpdateAge } = getAuthEnv();

  return {
    adapter: createAuthAdapter(
      DrizzleAdapter(getDb(), {
        usersTable: users,
        accountsTable: accounts,
        sessionsTable: sessions,
        verificationTokensTable: verificationTokens,
      }),
    ),
    // Phase 2: add the Email (Magic Link) provider here; verification_tokens is already in place.
    providers: [
      Google({
        checks: ["pkce", "state", "nonce"],
        authorization: { params: { scope: "openid email profile" } },
      }),
    ],
    session: { strategy: "database", maxAge: sessionMaxAge, updateAge: sessionUpdateAge },
    pages: { signIn: "/auth/login", error: "/auth/login" },
    callbacks: {
      signIn: ({ profile }) => profile?.email_verified === true,
      // Expose only id, name, email and image to the session.
      session: ({ session, user }) => ({
        expires: session.expires,
        user: {
          id: user.id,
          name: user.name ?? null,
          email: user.email,
          image: user.image ?? null,
        },
      }),
    },
    events: {
      // Best-effort cleanup of expired rows; Auth.js also deletes an expired session when it is read.
      signIn: () => void purgeExpiredSessions().catch(() => {}),
    },
    logger: {
      // Log the error type and Postgres code only: default logging can include queries and params.
      error(error) {
        const code = (error as { cause?: { err?: { cause?: { code?: string } } } }).cause?.err
          ?.cause?.code;
        console.error("[auth] error:", error.name, ...(code ? [`code=${code}`] : []));
      },
    },
  };
});
