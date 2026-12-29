import Firecrawl, { type DeveloperSearchResult } from "firecrawl";
import { env, requireEnvKey } from "../config/env";

let client: Firecrawl | null = null;

export function getFirecrawlClient(): Firecrawl {
  client ??= new Firecrawl({
    apiKey: requireEnvKey("FIRECRAWL_API_KEY"),
    apiUrl: env.FIRECRAWL_BASE_URL,
    timeoutMs: env.FIRECRAWL_TIMEOUT_MS,
    maxRetries: 1,
  });
  return client;
}

export function warmupFirecrawl(): void {
  if (!env.FIRECRAWL_API_KEY) return;
  getFirecrawlClient();
  void fetch(env.FIRECRAWL_BASE_URL, { method: "HEAD" }).catch(() => {});
}

export function formatFirecrawlError(
  error: unknown,
  fallback = "Firecrawl request failed",
): string {
  const err = error as { statusCode?: number; status?: number } | null;
  const status = err?.statusCode ?? err?.status;
  return typeof status === "number" ? `${fallback} (HTTP ${status})` : fallback;
}

export function extractPassageTexts(
  passages?: ReadonlyArray<{ text?: string }> | null,
): string[] {
  if (!passages?.length) return [];
  const texts: string[] = [];
  for (const passage of passages) {
    const text = passage.text?.trim();
    if (text) texts.push(text);
  }
  return texts;
}

export function extractSpdxLicense(raw: DeveloperSearchResult["license"]): string | undefined {
  if (typeof raw === "string") return raw.trim() || undefined;
  if (raw && typeof raw === "object" && typeof raw.spdx_id === "string") {
    return raw.spdx_id.trim() || undefined;
  }
  return undefined;
}
