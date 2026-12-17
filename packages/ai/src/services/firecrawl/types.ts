import type { WebSearchResultData } from "@satyaki/types";

export interface FirecrawlScrapeCallOptions {
  readonly formats?: Array<"markdown" | "html">;
  readonly onlyMainContent?: boolean;
  readonly maxAge?: number;
  readonly timeout?: number;
}

export interface FirecrawlDocumentMetadataLike {
  readonly title?: string;
  readonly description?: string;
  readonly ogTitle?: string;
  readonly ogDescription?: string;
  readonly publishedTime?: string;
  readonly modifiedTime?: string;
  readonly sourceURL?: string;
  readonly url?: string;
}

export interface FirecrawlDocumentLike {
  readonly markdown?: string;
  readonly html?: string;
  readonly metadata?: FirecrawlDocumentMetadataLike;
}

export interface FirecrawlClientLike {
  scrape(
    url: string,
    options?: FirecrawlScrapeCallOptions,
  ): Promise<FirecrawlDocumentLike>;
}

export interface FirecrawlScrapedPage {
  readonly url: string;
  readonly title?: string;
  readonly description?: string;
  readonly markdown: string;
  readonly publishedAt?: string;
}

export interface FirecrawlScrapeErrorEntry {
  readonly url: string;
  readonly error: string;
}

export interface FirecrawlScrapeResult {
  readonly urls: string[];
  readonly pages: FirecrawlScrapedPage[];
  readonly errors: FirecrawlScrapeErrorEntry[];
  readonly resultData: WebSearchResultData;
}

export interface FirecrawlScrapeProvider {
  readonly id: string;
  available(): boolean;
  scrape(url: string, signal?: AbortSignal): Promise<FirecrawlScrapedPage>;
}
