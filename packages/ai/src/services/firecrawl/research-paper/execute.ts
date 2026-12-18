import {
  RESEARCH_PAPER_TOKEN,
  type ResearchPaperItem,
  type WebSearchSource,
} from "@satyaki/types";
import { createLinkedTimeoutSignal } from "../../../common/async/linked-timeout.js";
import { WebSearchError } from "../../web-search/errors.js";
import { FIRECRAWL_DEFAULT_TIMEOUT_MS } from "../config.js";
import { createAbortedResearchError } from "./provider.js";
import { extractResearchPaperQuery } from "./query.js";
import {
  FIRECRAWL_RESEARCH_DEFAULT_K,
  FIRECRAWL_RESEARCH_MAX_ABSTRACT_CHARS,
  FIRECRAWL_RESEARCH_MAX_K,
  FIRECRAWL_RESEARCH_MAX_TOTAL_CHARS,
  FIRECRAWL_RESEARCH_SNIPPET_MAX_CHARS,
  type FirecrawlResearchPaperProvider,
  type FirecrawlResearchPaperSearchResult,
} from "./types.js";

function truncateCleanText(text: string, maxChars: number): string {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= maxChars) return compact;
  if (maxChars <= 3) return compact.slice(0, Math.max(0, maxChars));
  return `${compact.slice(0, maxChars - 3).trimEnd()}...`;
}

function formatAuthorsSummary(authors: readonly string[]): string {
  if (authors.length === 0) return "";
  if (authors.length <= 3) return authors.join(", ");
  return `${authors.slice(0, 3).join(", ")} +${authors.length - 3} more`;
}

function buildPaperSourceSnippet(paper: ResearchPaperItem): string | undefined {
  const authorPrefix = formatAuthorsSummary(paper.authors);
  const idLabel = paper.primaryId ? `[${paper.primaryId}]` : "";
  const metaHeader = [idLabel, authorPrefix].filter(Boolean).join(" · ");
  const body = paper.abstract
    ? truncateCleanText(paper.abstract, FIRECRAWL_RESEARCH_SNIPPET_MAX_CHARS)
    : "";

  const combined = [metaHeader, body].filter(Boolean).join(" — ");
  return combined
    ? truncateCleanText(combined, FIRECRAWL_RESEARCH_SNIPPET_MAX_CHARS + 64)
    : undefined;
}

function boundPapersContextBudget(
  papers: readonly ResearchPaperItem[],
  maxAbstractChars: number,
  maxTotalChars: number,
): ResearchPaperItem[] {
  let remaining = maxTotalChars;
  const bounded: ResearchPaperItem[] = [];

  for (const paper of papers) {
    if (!paper.abstract) {
      bounded.push(paper);
      continue;
    }

    const budget = Math.max(0, Math.min(maxAbstractChars, remaining));
    if (budget === 0) {
      const paperWithoutAbstract = { ...paper };
      delete paperWithoutAbstract.abstract;
      bounded.push(paperWithoutAbstract);
      continue;
    }

    const trimmedAbstract = truncateCleanText(paper.abstract, budget);
    remaining -= trimmedAbstract.length;
    bounded.push({
      ...paper,
      abstract: trimmedAbstract,
    });
  }

  return bounded;
}

export async function executeFirecrawlResearchPaperSearch(params: {
  query: string;
  provider: FirecrawlResearchPaperProvider;
  k?: number;
  maxAbstractChars?: number;
  maxTotalChars?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<FirecrawlResearchPaperSearchResult> {
  const cleanQuery = extractResearchPaperQuery(params.query);
  if (!cleanQuery) {
    throw new WebSearchError(
      `Please enter a research paper topic or query after ${RESEARCH_PAPER_TOKEN}.`,
      "WEB_INVALID_ARGS",
    );
  }

  const limit = Math.min(
    FIRECRAWL_RESEARCH_MAX_K,
    Math.max(1, Math.trunc(params.k ?? FIRECRAWL_RESEARCH_DEFAULT_K)),
  );
  const maxAbstractChars =
    params.maxAbstractChars ?? FIRECRAWL_RESEARCH_MAX_ABSTRACT_CHARS;
  const maxTotalChars =
    params.maxTotalChars ?? FIRECRAWL_RESEARCH_MAX_TOTAL_CHARS;
  const timeoutMs = params.timeoutMs ?? FIRECRAWL_DEFAULT_TIMEOUT_MS;

  const { signal, cleanup } = createLinkedTimeoutSignal(
    timeoutMs,
    params.signal,
    "Research paper search timed out.",
  );

  try {
    if (signal.aborted) {
      throw createAbortedResearchError(signal.reason);
    }

    const rawResult = await params.provider.searchPapers(
      {
        query: cleanQuery,
        k: limit,
      },
      signal,
    );

    if (signal.aborted) {
      throw createAbortedResearchError(signal.reason);
    }

    const seenKeys = new Set<string>();
    const uniquePapers: ResearchPaperItem[] = [];
    for (const paper of rawResult.papers) {
      const dedupeKey = `${paper.primaryId.toLowerCase()}|${paper.url.toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      uniquePapers.push(paper);
      if (uniquePapers.length >= limit) break;
    }

    const truncated =
      rawResult.papers.length > uniquePapers.length &&
      uniquePapers.length >= limit;
    const papers = boundPapersContextBudget(
      uniquePapers,
      maxAbstractChars,
      maxTotalChars,
    );

    const sources: WebSearchSource[] = papers.map((paper) => {
      const snippet = buildPaperSourceSnippet(paper);
      const publishedAt = paper.createdDate ?? paper.updateDate;
      return {
        url: paper.url,
        title: paper.title,
        ...(snippet ? { snippet } : {}),
        ...(publishedAt ? { publishedAt } : {}),
      };
    });

    return {
      query: cleanQuery,
      papers,
      ...(rawResult.requestId ? { requestId: rawResult.requestId } : {}),
      ...(rawResult.latencyMs !== undefined
        ? { latencyMs: rawResult.latencyMs }
        : {}),
      resultData: {
        queries: [cleanQuery],
        sources,
        papers,
        truncated,
        ...(rawResult.partial !== undefined
          ? { partial: rawResult.partial }
          : {}),
        provider: params.provider.id,
      },
    };
  } finally {
    cleanup();
  }
}
