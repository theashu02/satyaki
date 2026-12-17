import { isIP } from "node:net";
import { FIRECRAWL_MAX_URLS } from "./config.js";

const PROMPT_URL_RE = /https?:\/\/[^\s<>"'`]+/gi;

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const a = parts[0]!;
  const b = parts[1]!;

  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isBlockedIpv6(ip: string): boolean {
  const normalized = ip.replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("::ffff:")) {
    return isBlockedIpv4(normalized.slice("::ffff:".length));
  }
  return /^fe[89ab]|^f[cd]/.test(normalized);
}

export function isUnsafeScrapeHost(hostname: string): boolean {
  const bare = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!bare) return true;
  if (
    bare === "localhost" ||
    bare.endsWith(".localhost") ||
    bare.endsWith(".local") ||
    bare.endsWith(".internal")
  ) {
    return true;
  }

  const ipVersion = isIP(bare);
  if (ipVersion === 4) return isBlockedIpv4(bare);
  if (ipVersion === 6) return isBlockedIpv6(bare);
  return false;
}

function trimTrailingUrlPunctuation(raw: string): string {
  let candidate = raw.replace(/[.,;:!?'"\]]+$/g, "");
  while (candidate.endsWith(")")) {
    const opens = (candidate.match(/\(/g) ?? []).length;
    const closes = (candidate.match(/\)/g) ?? []).length;
    if (closes <= opens) break;
    candidate = candidate.slice(0, -1).replace(/[.,;:!?'"\]]+$/g, "");
  }
  return candidate;
}

export function extractScrapeUrlsFromPrompt(
  prompt: string,
  maxUrls: number = FIRECRAWL_MAX_URLS,
): string[] {
  const matches = prompt.match(PROMPT_URL_RE);
  if (!matches || matches.length === 0) return [];

  const limit = Math.max(1, maxUrls);
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const rawMatch of matches) {
    const candidate = trimTrailingUrlPunctuation(rawMatch);
    if (!candidate) continue;

    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      continue;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
    if (parsed.username || parsed.password) continue;
    if (isUnsafeScrapeHost(parsed.hostname)) continue;

    if (seen.has(parsed.href)) continue;
    seen.add(parsed.href);
    urls.push(parsed.href);

    if (urls.length >= limit) break;
  }

  return urls;
}
