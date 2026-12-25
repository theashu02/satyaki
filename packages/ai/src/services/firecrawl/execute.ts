import type { WebSearchSource } from "@satyaki/types";
import { createLinkedTimeoutSignal } from "../../common/async/linked-timeout.js";
import { sanitizeProviderError } from "../../common/errors/sanitize-provider-error.js";
import { WebSearchError } from "../web-search/errors.js";
import {
  FIRECRAWL_DEFAULT_TIMEOUT_MS,
  FIRECRAWL_MAX_CHARS_PER_PAGE,
  FIRECRAWL_MAX_CHARS_TOTAL,
  FIRECRAWL_MAX_URLS,
  FIRECRAWL_SNIPPET_MAX_CHARS,
} from "./config.js";
import type {
  FirecrawlScrapedPage,
  FirecrawlScrapeErrorEntry,
  FirecrawlScrapeProvider,
  FirecrawlScrapeResult,
} from "./types.js";
import {
  clampIndexResultCount,
  truncatePreservingMarkdown,
} from "./shared.js";
import { createAbortedScrapeError } from "./provider.js";

const SNIPPET_PRE_SLICE_CHARS = FIRECRAWL_SNIPPET_MAX_CHARS * 4;
const MD_IMAGE_RE = /!\[([^\]]*)\]\([^)]*\)/g;
const MD_LINK_RE = /\[([^\]]+)\]\([^)]*\)/g;
const MD_SYMBOLS_RE = /[`#*_>|]/g;
const WHITESPACE_RE = /\s+/g;

function stripMarkdownForSnippet(text: string): string {
  return text
    .replace(MD_IMAGE_RE, "$1")
    .replace(MD_LINK_RE, "$1")
    .replace(MD_SYMBOLS_RE, " ")
    .replace(WHITESPACE_RE, " ")
    .trim();
}

function toCompactSnippet(page: FirecrawlScrapedPage): string | undefined {
  const raw = page.description?.trim() || page.markdown.trim();
  if (!raw) return undefined;

  let compact = stripMarkdownForSnippet(
    raw.length > SNIPPET_PRE_SLICE_CHARS
      ? raw.slice(0, SNIPPET_PRE_SLICE_CHARS)
      : raw,
  );
  if (
    raw.length > SNIPPET_PRE_SLICE_CHARS &&
    compact.length < FIRECRAWL_SNIPPET_MAX_CHARS
  ) {
    compact = stripMarkdownForSnippet(raw);
  }

  if (!compact) return undefined;
  return compact.length > FIRECRAWL_SNIPPET_MAX_CHARS
    ? compact.slice(0, FIRECRAWL_SNIPPET_MAX_CHARS).trimEnd() + "..."
    : compact;
}

function capPageMarkdown(
  pages: readonly FirecrawlScrapedPage[],
  maxCharsPerPage: number,
  maxCharsTotal: number,
): FirecrawlScrapedPage[] {
  let remaining = maxCharsTotal;
  const bounded: FirecrawlScrapedPage[] = [];

  for (const page of pages) {
    if (remaining <= 0) {
      bounded.push({ ...page, markdown: "" });
      continue;
    }
    const budget = Math.max(0, Math.min(maxCharsPerPage, remaining));
    const { text } = truncatePreservingMarkdown(
      page.markdown,
      budget,
      "\n...[truncated]",
    );
    remaining -= text.length;
    bounded.push({ ...page, markdown: text });
  }

  return bounded;
}

export async function executeFirecrawlScrape(params: {
  urls: readonly string[];
  provider: FirecrawlScrapeProvider;
  maxUrls?: number;
  maxCharsPerPage?: number;
  maxCharsTotal?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<FirecrawlScrapeResult> {
  const maxUrls = clampIndexResultCount(
    params.maxUrls,
    FIRECRAWL_MAX_URLS,
    Number.MAX_SAFE_INTEGER,
  );
  const uniqueUrls = new Set<string>();
  let truncated = false;
  for (const raw of params.urls) {
    const url = raw.trim();
    if (!url || uniqueUrls.has(url)) continue;
    if (uniqueUrls.size >= maxUrls) {
      truncated = true;
      break;
    }
    uniqueUrls.add(url);
  }
  const targetUrls = [...uniqueUrls];
  if (targetUrls.length === 0) {
    throw new WebSearchError(
      "At least one valid website URL is required.",
      "WEB_INVALID_ARGS",
    );
  }

  const maxCharsPerPage =
    params.maxCharsPerPage ?? FIRECRAWL_MAX_CHARS_PER_PAGE;
  const maxCharsTotal = params.maxCharsTotal ?? FIRECRAWL_MAX_CHARS_TOTAL;
  const timeoutMs = params.timeoutMs ?? FIRECRAWL_DEFAULT_TIMEOUT_MS;

  const { signal, cleanup } = createLinkedTimeoutSignal(
    timeoutMs,
    params.signal,
    "Website scrape timed out.",
  );

  try {
    if (signal.aborted) {
      throw createAbortedScrapeError(signal.reason);
    }

    const rawPages: FirecrawlScrapedPage[] = [];
    const errors: FirecrawlScrapeErrorEntry[] = [];
    for (
      let start = 0;
      start < targetUrls.length;
      start += FIRECRAWL_MAX_URLS
    ) {
      const batch = targetUrls.slice(start, start + FIRECRAWL_MAX_URLS);
      const results = await Promise.allSettled(
        batch.map(async (url) => params.provider.scrape(url, signal)),
      );
      if (signal.aborted) throw createAbortedScrapeError(signal.reason);
      results.forEach((entry, index) => {
        const url = batch[index]!;
        if (entry.status === "fulfilled") rawPages.push(entry.value);
        else
          errors.push({
            url,
            error: sanitizeProviderError(
              entry.reason,
              "Failed to scrape " + url + ".",
            ),
          });
      });
    }

    if (rawPages.length === 0) {
      throw new WebSearchError(
        errors[0]?.error ?? "Failed to scrape the requested website.",
        "WEB_PROVIDER_ERROR",
      );
    }

    const pages = capPageMarkdown(rawPages, maxCharsPerPage, maxCharsTotal);
    const sources: WebSearchSource[] = pages.map((page) => {
      const snippet = toCompactSnippet(page);
      return {
        url: page.url,
        ...(page.title ? { title: page.title } : {}),
        ...(snippet ? { snippet } : {}),
        ...(page.publishedAt ? { publishedAt: page.publishedAt } : {}),
      };
    });

    return {
      urls: targetUrls,
      pages,
      errors,
      resultData: {
        queries: targetUrls,
        sources,
        truncated,
        provider: params.provider.id,
      },
    };
  } finally {
    cleanup();
  }
}
