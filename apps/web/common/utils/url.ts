export function safeWebHref(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? url
      : undefined;
  } catch {
    return undefined;
  }
}

export function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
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

export function cleanReadableText(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*$/g, "$1")
    .replace(/(^|\s)#{1,6}\s+/g, "$1")
    .replace(/\*{1,3}|_{1,2}|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatWebSourceCountLabel(
  count: number,
  isScrape: boolean,
): string {
  const singular = isScrape ? "page" : "source";
  return `${count} ${count === 1 ? singular : `${singular}s`}`;
}

export function sourceDisplayLabel(url: string, title?: string): string {
  const cleanedTitle = title ? cleanReadableText(title) : "";
  if (cleanedTitle) return cleanedTitle;
  return sourceHostname(url);
}
