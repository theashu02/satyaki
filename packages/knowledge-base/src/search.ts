import {
  PageSearchClient,
  type DocumentItem,
  type PageIndexClient,
  type PageSearchResult,
} from "@pageindex/sdk";
import type { ModelMessage } from "ai";
import { createTtlCache } from "./cache.js";

const SEARCH_CACHE_TTL_MS = 60_000;
const MAX_RETRIEVED_TEXT_CHARS = 24_000;
const MAX_CHARS_PER_PAGE = 5_000;
const MAX_VISION_PAGES = 3;
const DEFAULT_MAX_DOCUMENTS = 3;
const DEFAULT_TOP_K_PAGES = 5;

const CATALOG_INTENT_RE =
  /^(?:please\s+)?(?:list|show|what(?:'s| is| are)?)\s+(?:all\s+)?(?:the\s+|my\s+)?(?:available\s+|uploaded\s+|indexed\s+)?(?:documents?|files?|pdfs?|sources?|folders?)(?:\s+(?:are\s+)?(?:in|inside|currently|available|uploaded|stored|do i have).*)?[?!.]*$/i;

const REFERENTIAL_FOLLOWUP_RE =
  /\b(it|its|they|them|their|this|that|these|those|above|previous|same|more details?|elaborate|explain further)\b/i;

export interface RetrievedPageExcerpt {
  docId: string;
  docName: string;
  page: number;
  relevance: number;
  read: "text" | "image";
  text: string;
}

export interface RetrievedPageImage {
  docId: string;
  docName: string;
  page: number;
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}

export interface PageSearchRetrievalOutcome {
  queries: string[];
  pages: RetrievedPageExcerpt[];
  images: RetrievedPageImage[];
  usage?: PageSearchResult["usage"];
  seconds?: number;
  fromCache: boolean;
  error?: string;
}

export interface RunPageSearchOptions {
  folderId: string;
  completedDocs: readonly DocumentItem[];
  queries: string[];
  client: PageIndexClient;
  searchClient?: PageSearchClient;
  maxDocuments?: number;
  topKPages?: number;
  enableVision?: boolean;
  signal?: AbortSignal;
}

export type PageImageUrlBuilder = (docId: string, page: number) => string;

const searchCache = createTtlCache<PageSearchRetrievalOutcome>();

export function detectImageMimeType(bytes: Uint8Array): RetrievedPageImage["mimeType"] {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return "image/jpeg";
}

function extractText(message: ModelMessage): string {
  if (typeof message.content === "string") return message.content.trim();
  return message.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join(" ")
    .trim();
}

export function isCatalogListingQuery(messages: readonly ModelMessage[]): boolean {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg?.role === "user") {
      const text = extractText(msg);
      return text.length > 0 && CATALOG_INTENT_RE.test(text);
    }
  }
  return false;
}

export function buildPageSearchQueries(messages: readonly ModelMessage[]): string[] {
  let latest: string | undefined;
  let previous: string | undefined;

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg?.role !== "user") continue;
    const text = extractText(msg);
    if (!text) continue;
    if (!latest) latest = text;
    else {
      previous = text;
      break;
    }
  }

  if (!latest) return [];
  const normalizedLatest = latest.slice(0, 1_800);
  if (
    previous &&
    (normalizedLatest.length < 120 || REFERENTIAL_FOLLOWUP_RE.test(normalizedLatest))
  ) {
    return [`${previous.slice(0, 400)} — Follow-up: ${normalizedLatest}`.slice(0, 1_950)];
  }
  return [normalizedLatest];
}

export function clearPageSearchCache(): void {
  searchCache.clear();
}

function selectTopPages(
  result: PageSearchResult,
  docNameById: ReadonlyMap<string, string>,
): RetrievedPageExcerpt[] {
  const bestByPage = new Map<string, RetrievedPageExcerpt>();

  for (const { documents } of result.results) {
    for (const doc of documents) {
      const docName = doc.name ?? docNameById.get(doc.id) ?? doc.id;
      for (const page of doc.pages) {
        const key = `${doc.id}#${page.page}`;
        const existing = bestByPage.get(key);
        if (existing && existing.relevance >= page.relevance) continue;
        bestByPage.set(key, {
          docId: doc.id,
          docName,
          page: page.page,
          relevance: page.relevance,
          read: page.read,
          text: (page.text ?? "").trim().slice(0, MAX_CHARS_PER_PAGE),
        });
      }
    }
  }

  const pages: RetrievedPageExcerpt[] = [];
  let usedChars = 0;
  for (const excerpt of [...bestByPage.values()].sort((a, b) => b.relevance - a.relevance)) {
    if (pages.length > 0 && usedChars + excerpt.text.length > MAX_RETRIEVED_TEXT_CHARS) break;
    pages.push(excerpt);
    usedChars += excerpt.text.length;
  }
  return pages;
}

async function renderPageImages(
  pages: readonly RetrievedPageExcerpt[],
  client: PageIndexClient,
  signal?: AbortSignal,
): Promise<RetrievedPageImage[]> {
  const settled = await Promise.allSettled(
    pages.slice(0, MAX_VISION_PAGES).map(async (p) => {
      const bytes = await client.api.pageImage(p.docId, p.page, { signal });
      return {
        docId: p.docId,
        docName: p.docName,
        page: p.page,
        bytes,
        mimeType: detectImageMimeType(bytes),
      };
    }),
  );
  return settled.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

export async function runScopedPageSearch(
  options: RunPageSearchOptions,
): Promise<PageSearchRetrievalOutcome> {
  const {
    folderId,
    completedDocs,
    queries,
    client,
    maxDocuments = DEFAULT_MAX_DOCUMENTS,
    topKPages = DEFAULT_TOP_K_PAGES,
    enableVision = false,
    signal,
  } = options;

  if (queries.length === 0 || completedDocs.length === 0) {
    return { queries, pages: [], images: [], fromCache: false };
  }

  const cacheKey = String(
    Bun.hash(
      [
        folderId,
        completedDocs
          .map((d) => d.id)
          .sort()
          .join(","),
        `${maxDocuments}:${topKPages}`,
        enableVision ? "v" : "t",
        queries.join("||"),
      ].join("::"),
    ),
  );
  const cached = searchCache.get(cacheKey);
  if (cached) return { ...cached, fromCache: true };

  const searchClient = options.searchClient ?? new PageSearchClient({ client });

  try {
    const searchOptions =
      completedDocs.length === 1
        ? { docId: completedDocs[0]!.id }
        : {
            folderId,
            recursive: true,
            maxDocuments: Math.min(maxDocuments, completedDocs.length),
          };
    const result = await searchClient.search(queries, {
      ...searchOptions,
      topK: topKPages,
      includeText: true,
      signal,
    });

    const pages = selectTopPages(result, new Map(completedDocs.map((d) => [d.id, d.name])));
    const images = enableVision ? await renderPageImages(pages, client, signal) : [];

    const outcome: PageSearchRetrievalOutcome = {
      queries,
      pages,
      images,
      usage: result.usage,
      seconds: result.seconds,
      fromCache: false,
    };
    searchCache.set(cacheKey, outcome, SEARCH_CACHE_TTL_MS);
    return outcome;
  } catch (error) {
    return {
      queries,
      pages: [],
      images: [],
      fromCache: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function formatRetrievedPagesPrompt(
  pages: readonly RetrievedPageExcerpt[],
  buildPageImageUrl?: PageImageUrlBuilder,
): string {
  if (pages.length === 0) return "";
  const blocks = pages.map((p) => {
    const visualNote =
      p.read === "image" ? " [visual/diagram page — extracted text may be partial]" : "";
    const imageUrlLine = buildPageImageUrl
      ? `\nPage image URL: ${buildPageImageUrl(p.docId, p.page)}`
      : "";
    return `### [${p.docName}, p. ${p.page}] (relevance: ${p.relevance.toFixed(1)})${visualNote}${imageUrlLine}\n${p.text || "(no text extracted)"}`;
  });
  return `\n\nPre-retrieved relevant pages from this user's documents:\n\n${blocks.join("\n\n---\n\n")}`;
}
