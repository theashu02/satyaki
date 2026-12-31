import "server-only";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth from "next-auth";
import type { Adapter } from "next-auth/adapters";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import { getDb, purgeExpiredSessions } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";
import { getAuthEnv } from "@/lib/env";
import { sendMagicLinkEmail } from "@/services/mail";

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
    providers: [
      Google({
        checks: ["pkce", "state", "nonce"],
        authorization: { params: { scope: "openid email profile" } },
      }),
      Nodemailer({
        server: "smtp://localhost",
        maxAge: 15 * 60,
        sendVerificationRequest: sendMagicLinkEmail,
      }),
    ],
    session: { strategy: "database", maxAge: sessionMaxAge, updateAge: sessionUpdateAge },
    pages: { signIn: "/auth/login", error: "/auth/login", verifyRequest: "/auth/login" },
    callbacks: {
      signIn: ({ account, profile }) => {
        if (account?.provider === "google") return profile?.email_verified === true;
        return account?.provider === "nodemailer";
      },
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
      signIn: () => void purgeExpiredSessions().catch(() => {}),
    },
    logger: {
      error(error) {
        const code = (error as { cause?: { err?: { cause?: { code?: string } } } }).cause?.err
          ?.cause?.code;
        const devMessage =
          process.env.NODE_ENV !== "production" && error.message ? [error.message] : [];
        console.error(
          "[auth] error:",
          error.name,
          ...(code ? [`code=${code}`] : []),
          ...devMessage,
        );
      },
    },
  };
});
