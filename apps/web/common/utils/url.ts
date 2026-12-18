const IPV4_HOST_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
const NEEDS_MARKDOWN_CLEAN_RE = /[<![`*_#]/;
const NEEDS_WHITESPACE_COLLAPSE_RE = /[\r\n\t]| {2,}/;

export interface ParsedSourceUrlMeta {
  readonly href?: string;
  readonly host: string;
  readonly faviconUrl?: string;
}

function tryParseUrl(url: string): URL | undefined {
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}

function isHttpProtocol(parsed: URL): boolean {
  return parsed.protocol === "http:" || parsed.protocol === "https:";
}

function normalizedHost(parsed: URL): string {
  return parsed.hostname.replace(/^www\./, "");
}

function buildFaviconUrl(host: string): string | undefined {
  if (
    !host ||
    host === "localhost" ||
    IPV4_HOST_RE.test(host) ||
    host.includes(":")
  ) {
    return undefined;
  }
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
}

export function parseSourceUrlMeta(url: string): ParsedSourceUrlMeta {
  const parsed = tryParseUrl(url);
  if (!parsed) return { host: url };

  const host = normalizedHost(parsed);
  if (!isHttpProtocol(parsed)) {
    return { host: host || url };
  }
  const faviconUrl = buildFaviconUrl(host);
  return {
    href: url,
    host: host || url,
    ...(faviconUrl ? { faviconUrl } : {}),
  };
}

export function safeWebHref(url: string): string | undefined {
  const parsed = tryParseUrl(url);
  return parsed && isHttpProtocol(parsed) ? url : undefined;
}

export function extractHostname(url: string): string {
  const parsed = tryParseUrl(url);
  return parsed ? normalizedHost(parsed) : "";
}

export function formatSourceHostsPreview(
  sources: readonly { url: string }[],
  maxHosts = 3,
): string | undefined {
  const uniqueHosts: string[] = [];
  for (const source of sources) {
    const host = extractHostname(source.url);
    if (host && !uniqueHosts.includes(host)) {
      uniqueHosts.push(host);
      if (uniqueHosts.length >= maxHosts) break;
    }
  }
  if (uniqueHosts.length === 0) return undefined;
  return uniqueHosts.join(", ");
}

export function sourceHostname(url: string): string {
  return extractHostname(url) || url;
}

export function sourceFaviconUrl(url: string): string | undefined {
  const parsed = tryParseUrl(url);
  if (!parsed || !isHttpProtocol(parsed)) return undefined;
  return buildFaviconUrl(normalizedHost(parsed));
}

export function cleanReadableText(text: string): string {
  let cleaned = NEEDS_MARKDOWN_CLEAN_RE.test(text)
    ? text
        .replace(/<!--[\s\S]*?-->/g, " ")
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]*$/g, "$1")
        .replace(/(^|\s)#{1,6}\s+/g, "$1")
        .replace(/\*{1,3}|_{1,2}|`/g, "")
    : text;

  if (NEEDS_WHITESPACE_COLLAPSE_RE.test(cleaned)) {
    cleaned = cleaned.replace(/\s+/g, " ");
  }
  return cleaned.trim();
}

export function formatWebSourceCountLabel(
  count: number,
  kind: boolean | "web" | "scrape" | "research" = false,
): string {
  const singular =
    kind === "research"
      ? "paper"
      : kind === true || kind === "scrape"
        ? "page"
        : "source";
  return `${count} ${count === 1 ? singular : `${singular}s`}`;
}

export function sourceDisplayLabel(url: string, title?: string): string {
  const cleanedTitle = title ? cleanReadableText(title) : "";
  if (cleanedTitle) return cleanedTitle;
  return sourceHostname(url);
}
