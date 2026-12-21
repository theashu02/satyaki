import { treaty, type Treaty } from "@elysiajs/eden";
import type { App } from "@satyaki/api";

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"
).replace(/\/+$/, "");

export const api: Treaty.Create<App> = treaty<App>(API_URL, {
  fetch: { credentials: "include" },
  throwHttpError: true,
  parseDate: false,
});

export function unwrapApiError(error: unknown, fallback: string): Error {
  if (error instanceof Error) return error;
  if (
    typeof error === "object" &&
    error !== null &&
    "value" in error &&
    typeof (error as { value?: unknown }).value === "object" &&
    (error as { value?: { error?: string } }).value?.error
  ) {
    return new Error((error as { value: { error: string } }).value.error);
  }
  return new Error(fallback);
}
