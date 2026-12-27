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
  if (typeof error === "object" && error !== null && "value" in error) {
    const value = error.value;
    if (
      typeof value === "object" &&
      value !== null &&
      "error" in value &&
      typeof value.error === "string" &&
      value.error
    ) {
      return new Error(value.error);
    }
  }
  return new Error(fallback);
}

export async function requestApiData<T>(
  run: () => Promise<{ data: T | null; error: unknown }>,
  fallback: string,
): Promise<T> {
  try {
    const response = await run();
    if (response.error || response.data === null) {
      throw unwrapApiError(response.error, fallback);
    }
    return response.data;
  } catch (error) {
    throw unwrapApiError(error, fallback);
  }
}
