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
import { createAbortedScrapeError } from "./provider.js";

const SNIPPET_PRE_SLICE_CHARS = FIRECRAWL_SNIPPET_MAX_CHARS * 4;

function stripMarkdownForSnippet(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`#*_>|]/g, " ")
    .replace(/\s+/g, " ")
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
    const budget = Math.min(maxCharsPerPage, remaining);
    const trimmed = page.markdown.trim();
    const text =
      trimmed.length > budget
        ? trimmed.slice(0, budget).trimEnd() + "\n...[truncated]"
        : trimmed;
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
  const maxUrls = Math.max(1, params.maxUrls ?? FIRECRAWL_MAX_URLS);
  const targetUrls = [...new Set(params.urls.map((u) => u.trim()).filter(Boolean))].slice(
    0,
    maxUrls,
  );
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

    const settled = await Promise.allSettled(
      targetUrls.map((url) => params.provider.scrape(url, signal)),
    );

    if (signal.aborted) {
      throw createAbortedScrapeError(signal.reason);
    }

    const rawPages: FirecrawlScrapedPage[] = [];
    const errors: FirecrawlScrapeErrorEntry[] = [];

    settled.forEach((entry, idx) => {
      const targetUrl = targetUrls[idx]!;
      if (entry.status === "fulfilled") {
        rawPages.push(entry.value);
      } else {
        errors.push({
          url: targetUrl,
          error: sanitizeProviderError(
            entry.reason,
            `Failed to scrape ${targetUrl}.`,
          ),
        });
      }
    });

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
        truncated: targetUrls.length < params.urls.length,
        provider: params.provider.id,
      },
    };
  } finally {
    cleanup();
  }
}
