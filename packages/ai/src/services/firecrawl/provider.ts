import { Firecrawl } from "firecrawl";
import { sanitizeProviderError } from "../../common/errors/sanitize-provider-error.js";
import { WebSearchError } from "../web-search/errors.js";
import {
  FIRECRAWL_DEFAULT_BASE_URL,
  FIRECRAWL_DEFAULT_MAX_AGE_MS,
  FIRECRAWL_DEFAULT_TIMEOUT_MS,
  resolveFirecrawlConfig,
} from "./config.js";
import type {
  FirecrawlClientLike,
  FirecrawlDocumentLike,
  FirecrawlScrapedPage,
  FirecrawlScrapeProvider,
} from "./types.js";

export function createAbortedScrapeError(cause?: unknown): WebSearchError {
  return new WebSearchError("Website scrape aborted", "WEB_ABORTED", {
    cause,
  });
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    promise.catch(() => {});
    return Promise.reject(createAbortedScrapeError(signal.reason));
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      promise.catch(() => {});
      reject(createAbortedScrapeError(signal.reason));
    };

    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function mapDocumentToPage(
  requestedUrl: string,
  doc: FirecrawlDocumentLike,
): FirecrawlScrapedPage {
  const markdown = doc.markdown?.trim()
    ? doc.markdown.trim()
    : doc.html?.trim()
      ? stripHtmlToText(doc.html)
      : "";

  const meta = doc.metadata;
  const title = meta?.title?.trim() || meta?.ogTitle?.trim() || undefined;
  const description =
    meta?.description?.trim() || meta?.ogDescription?.trim() || undefined;
  const publishedAt =
    meta?.publishedTime?.trim() || meta?.modifiedTime?.trim() || undefined;
  const resolvedUrl =
    meta?.sourceURL?.trim() || meta?.url?.trim() || requestedUrl;

  return {
    url: resolvedUrl,
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    markdown,
    ...(publishedAt ? { publishedAt } : {}),
  };
}

let cachedClient: { key: string; client: FirecrawlClientLike } | null = null;

function getSharedFirecrawlClient(options: {
  apiKey: string;
  apiUrl: string;
  timeoutMs: number;
}): FirecrawlClientLike {
  const cacheKey = `${options.apiKey}\0${options.apiUrl}\0${options.timeoutMs}`;
  if (cachedClient?.key === cacheKey) {
    return cachedClient.client;
  }

  const client = new Firecrawl({
    apiKey: options.apiKey,
    apiUrl: options.apiUrl,
    timeoutMs: options.timeoutMs,
  }) as unknown as FirecrawlClientLike;
  cachedClient = { key: cacheKey, client };
  return client;
}

export class FirecrawlWebScrapeProvider implements FirecrawlScrapeProvider {
  readonly id = "firecrawl";

  constructor(
    private readonly options: {
      apiKey: string;
      baseUrl?: string;
      maxAgeMs?: number;
      timeoutMs?: number;
      client?: FirecrawlClientLike;
    },
  ) {}

  available(): boolean {
    if (this.options.client) return true;
    return (
      this.options.apiKey.trim().length > 0 &&
      URL.canParse(this.options.baseUrl ?? FIRECRAWL_DEFAULT_BASE_URL)
    );
  }

  async scrape(
    url: string,
    signal?: AbortSignal,
  ): Promise<FirecrawlScrapedPage> {
    const apiKey = this.options.apiKey.trim();
    if (!this.options.client && !apiKey) {
      throw new WebSearchError(
        "Missing FIRECRAWL_API_KEY environment variable.",
        "WEB_PROVIDER_CREDENTIAL_MISSING",
      );
    }

    if (signal?.aborted) {
      throw createAbortedScrapeError(signal.reason);
    }

    const apiUrl = (
      this.options.baseUrl?.trim() || FIRECRAWL_DEFAULT_BASE_URL
    ).replace(/\/$/, "");
    const timeoutMs = this.options.timeoutMs ?? FIRECRAWL_DEFAULT_TIMEOUT_MS;
    const maxAge = this.options.maxAgeMs ?? FIRECRAWL_DEFAULT_MAX_AGE_MS;

    const client =
      this.options.client ??
      getSharedFirecrawlClient({ apiKey, apiUrl, timeoutMs });

    try {
      const doc = await raceWithAbort(
        client.scrape(url, {
          formats: ["markdown", "html"],
          onlyMainContent: true,
          maxAge,
          timeout: timeoutMs,
        }),
        signal,
      );
      return mapDocumentToPage(url, doc);
    } catch (error) {
      if (error instanceof WebSearchError && error.code === "WEB_ABORTED") {
        throw error;
      }
      if (signal?.aborted) {
        throw createAbortedScrapeError(error);
      }
      throw new WebSearchError(
        sanitizeProviderError(error, `Failed to scrape ${url}.`, apiKey),
        "WEB_PROVIDER_ERROR",
        { cause: error },
      );
    }
  }
}

export function resolveConfiguredFirecrawlProvider(
  env: NodeJS.ProcessEnv = process.env,
): FirecrawlScrapeProvider {
  const cfg = resolveFirecrawlConfig(env);
  if (!cfg.apiKey) {
    return {
      id: "firecrawl",
      available: () => false,
      async scrape() {
        throw new WebSearchError(
          "Missing FIRECRAWL_API_KEY environment variable on the server.",
          "WEB_PROVIDER_CREDENTIAL_MISSING",
        );
      },
    };
  }

  return new FirecrawlWebScrapeProvider({
    apiKey: cfg.apiKey,
    baseUrl: cfg.baseUrl,
    maxAgeMs: cfg.maxAgeMs,
    timeoutMs: cfg.timeoutMs,
  });
}
