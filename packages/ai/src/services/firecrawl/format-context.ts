import { EXTERNAL_WEB_CONTENT_NOTICE } from "../web-search/config.js";
import type { FirecrawlScrapeResult } from "./types.js";

export function formatFirecrawlPromptContext(
  result: FirecrawlScrapeResult,
): string {
  const parts: string[] = [EXTERNAL_WEB_CONTENT_NOTICE];

  if (result.pages.length > 0) {
    for (const page of result.pages) {
      const header = page.title ? `${page.title} (${page.url})` : page.url;
      const body =
        page.markdown.trim() ||
        page.description?.trim() ||
        "No readable text extracted from this page.";
      parts.push(`### Source: ${header}\n${body}`);
    }
  }

  if (result.errors.length > 0) {
    const failedLines = result.errors.map(
      (err) => `- ${err.url}: ${err.error}`,
    );
    parts.push(`Failed scrapes:\n${failedLines.join("\n")}`);
  }

  parts.push(
    "Answer the user's request directly using the real-time scraped webpage content above, citing sources with markdown links [Title](url). Never invent facts or URLs not present in the scraped content.",
  );

  return parts.join("\n\n");
}
