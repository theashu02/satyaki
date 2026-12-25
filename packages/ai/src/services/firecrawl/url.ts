import { isIP } from "node:net";
import { FIRECRAWL_MAX_URLS } from "./config.js";

const PROMPT_URL_RE = /https?:\/\/[^\s<>"'`]+/gi;
const IPV6_BRACKETS_RE = /^\[|\]$/g;
const PRIVATE_IPV6_RE = /^fe[89ab]|^f[cd]/;
const TRAILING_PUNCTUATION = new Set([".", ",", ";", ":", "!", "?", "'", '"', "]"]);

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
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
  const normalized = ip.replace(IPV6_BRACKETS_RE, "").toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("::ffff:")) {
    return isBlockedIpv4(normalized.slice("::ffff:".length));
  }
  return PRIVATE_IPV6_RE.test(normalized);
}

export function isUnsafeScrapeHost(hostname: string): boolean {
  const bare = hostname.replace(IPV6_BRACKETS_RE, "").toLowerCase();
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
  let end = raw.length;
  if (end === 0) return raw;
  const last = raw[end - 1]!;
  if (last !== ")" && !TRAILING_PUNCTUATION.has(last)) {
    return raw;
  }

  let excessClosers = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === ")") excessClosers += 1;
    else if (ch === "(") excessClosers -= 1;
  }
  while (end > 0) {
    const char = raw[end - 1]!;
    if (char === ")" && excessClosers > 0) excessClosers -= 1;
    else if (!TRAILING_PUNCTUATION.has(char)) break;
    end -= 1;
  }
  return raw.slice(0, end);
}

export function extractScrapeUrlsFromPrompt(
  prompt: string,
  maxUrls: number = FIRECRAWL_MAX_URLS,
): string[] {
  const limit = Math.max(1, maxUrls);
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const [rawMatch] of prompt.matchAll(PROMPT_URL_RE)) {
    const candidate = trimTrailingUrlPunctuation(rawMatch);
    if (!candidate) continue;

    const parsed = URL.parse(candidate);
    if (!parsed) continue;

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
