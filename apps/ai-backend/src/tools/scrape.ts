import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { TOOL_DESCRIPTIONS } from "../config/descriptions";
import { env } from "../config/env";
import {
  baseSourceSchema,
  compactText,
  createSearchOutputSchema,
  hashCacheKey,
  normalizeSafeHttpUrl,
  withCache,
} from "../lib/utils";
import { withLogging } from "../logger";
import { formatFirecrawlError, getFirecrawlClient } from "../providers/firecrawl";

const MAX_URLS = 3;
const MAX_CHARS_PER_PAGE = 8_000;
const MAX_TOTAL_CHARS = 14_000;
const SNIPPET_CHARS = 320;
const SCRAPE_MAX_AGE_MS = 172_800_000;
const CACHE_TTL_SECONDS = 900;

const EMPTY_CONTENT_ERROR = "No readable content found on page";

const scrapedPageSchema = baseSourceSchema.extend({
  content: z.string(),
});

export type ScrapedPage = z.infer<typeof scrapedPageSchema>;

const inputSchema = z.object({
  urls: z
    .array(z.string().trim().min(1).max(2_048))
    .min(1)
    .max(MAX_URLS)
    .describe(TOOL_DESCRIPTIONS.scrapeUrl.urlsParam),
});

export type ScrapeUrlInput = z.infer<typeof inputSchema>;

const outputSchema = createSearchOutputSchema(scrapedPageSchema);
export type ScrapeUrlOutput = z.infer<typeof outputSchema>;

const TRUNCATED_SUFFIX = "\n\n...[truncated]";

function isWhitespaceCode(code: number): boolean {
  return (
    code <= 32 ||
    code === 0x00a0 ||
    (code >= 0x2000 && code <= 0x200a) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000 ||
    code === 0xfeff
  );
}

function truncateMarkdown(raw: string, maxChars: number): string {
  const len = raw.length;
  if (len <= maxChars) return raw.trim();

  let start = 0;
  while (start < len && isWhitespaceCode(raw.charCodeAt(start))) start++;
  if (len - start <= maxChars) return raw.slice(start).trimEnd();

  const head = raw.slice(start, start + maxChars);
  const minCut = Math.floor(maxChars * 0.8);
  const newlineCut = head.lastIndexOf("\n");
  const spaceCut = newlineCut >= minCut ? -1 : head.lastIndexOf(" ");
  const cut = newlineCut >= minCut ? newlineCut : spaceCut >= minCut ? spaceCut : maxChars;

  return `${head.slice(0, cut).trimEnd()}${TRUNCATED_SUFFIX}`;
}

async function scrapeSingleUrl(safeUrl: string): Promise<ScrapedPage> {
  const cacheKey = hashCacheKey("scrape", safeUrl);

  return withCache(
    cacheKey,
    CACHE_TTL_SECONDS,
    async () => {
      const doc = await getFirecrawlClient().scrape(safeUrl, {
        onlyMainContent: true,
        maxAge: SCRAPE_MAX_AGE_MS,
        parsers: ["pdf"],
        formats: ["markdown"],
        autoResume: false,
        timeout: env.FIRECRAWL_TIMEOUT_MS,
      });

      const content = truncateMarkdown(doc.markdown ?? "", MAX_CHARS_PER_PAGE);
      if (!content) throw new Error(EMPTY_CONTENT_ERROR);

      const resolvedUrl =
        normalizeSafeHttpUrl(doc.metadata?.sourceURL ?? doc.metadata?.url ?? "") ?? safeUrl;
      const title = doc.metadata?.title?.trim() || doc.metadata?.ogTitle?.trim() || resolvedUrl;
      const snippet = compactText(
        doc.metadata?.description || doc.metadata?.ogDescription || content,
        SNIPPET_CHARS,
      );

      return { title, url: resolvedUrl, snippet, content };
    },
    (page) => page.content.length > 0,
  );
}

export const runScrapeUrls = withLogging(
  "tool.scrapeUrl",
  async (input: ScrapeUrlInput, signal?: AbortSignal): Promise<ScrapeUrlOutput> => {
    if (signal?.aborted) throw signal.reason ?? new Error("Aborted");

    const seen = new Set<string>();
    const safeUrls: string[] = [];
    const errors: string[] = [];

    for (const raw of input.urls) {
      const normalized = normalizeSafeHttpUrl(raw);
      if (!normalized) {
        errors.push(`Invalid or restricted URL: ${raw}`);
        continue;
      }
      if (!seen.has(normalized)) {
        seen.add(normalized);
        safeUrls.push(normalized);
      }
    }

    if (!safeUrls.length) {
      return { results: [], error: errors.join("; ") || "No valid URLs provided" };
    }

    const perUrlLimit = Math.min(MAX_CHARS_PER_PAGE, Math.floor(MAX_TOTAL_CHARS / safeUrls.length));
    const settled = await Promise.allSettled(safeUrls.map(scrapeSingleUrl));

    if (signal?.aborted) throw signal.reason ?? new Error("Aborted");

    const results: ScrapedPage[] = [];
    for (let i = 0; i < settled.length; i++) {
      const entry = settled[i]!;
      if (entry.status === "fulfilled") {
        const page = entry.value;
        const body = page.content.endsWith(TRUNCATED_SUFFIX)
          ? page.content.slice(0, -TRUNCATED_SUFFIX.length)
          : page.content;
        results.push(
          body.length > perUrlLimit
            ? { ...page, content: truncateMarkdown(body, perUrlLimit) }
            : page,
        );
      } else {
        const reason = entry.reason;
        const msg =
          reason instanceof Error && reason.message === EMPTY_CONTENT_ERROR
            ? EMPTY_CONTENT_ERROR
            : formatFirecrawlError(reason, "Failed to scrape URL");
        errors.push(`${safeUrls[i]}: ${msg}`);
      }
    }

    return {
      results,
      ...(errors.length ? { error: errors.join("; ") } : {}),
    };
  },
  (input) => ({ urls: input.urls }),
);

export const scrapeUrlTool = createTool({
  id: "scrape-url",
  description: TOOL_DESCRIPTIONS.scrapeUrl.description,
  inputSchema,
  outputSchema,
  execute: (input, context) => runScrapeUrls(input, context?.abortSignal),
});
