import { Elysia } from "elysia";
import {
  resolvePdfPrincipal,
  type PdfPrincipal,
} from "../common/auth/pdf-session.js";
import { unauthorizedError } from "../common/errors/app-error.js";

/**
 * Reusable Elysia auth plugin exposing a `requireAuth` macro that resolves and
 * enforces an authenticated `PdfPrincipal` (non-null) on protected routes while
 * leaving public routes untouched.
 */
export function createAuthPlugin(sessionSecret?: string | null) {
  return new Elysia({
    name: "plugin:auth",
    seed: sessionSecret ?? "env-default",
  }).macro({
    requireAuth: {
      resolve({ request }): { principal: PdfPrincipal } {
        const principal = resolvePdfPrincipal(request, { sessionSecret });
        if (!principal) {
          throw unauthorizedError();
        }
        return { principal };
      },
    },
  });
}

/**
 * Reusable Elysia plugin that derives an optional `principal` (`PdfPrincipal | null`)
 * for routes that support both authenticated and anonymous flows.
 */
export function createOptionalAuthPlugin(sessionSecret?: string | null) {
  return new Elysia({
    name: "plugin:optional-auth",
    seed: sessionSecret ?? "env-default",
  }).derive({ as: "scoped" }, ({ request }): { principal: PdfPrincipal | null } => ({
    principal: resolvePdfPrincipal(request, { sessionSecret }),
  }));
}
