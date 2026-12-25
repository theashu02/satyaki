import {
  RESEARCH_PAPER_TOKEN,
  type ResearchPaperItem,
  type WebSearchSource,
} from "@satyaki/types";
import { createLinkedTimeoutSignal } from "../../../common/async/linked-timeout.js";
import { WebSearchError } from "../../web-search/errors.js";
import { FIRECRAWL_DEFAULT_TIMEOUT_MS } from "../config.js";
import {
  clampIndexResultCount,
  dedupeAndCap,
  normalizeBudget,
  truncateCleanText,
} from "../shared.js";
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
      const { abstract: _dropped, ...paperWithoutAbstract } = paper;
      void _dropped;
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

  const limit = clampIndexResultCount(
    params.k,
    FIRECRAWL_RESEARCH_DEFAULT_K,
    FIRECRAWL_RESEARCH_MAX_K,
  );
  const maxAbstractChars = normalizeBudget(
    params.maxAbstractChars,
    FIRECRAWL_RESEARCH_MAX_ABSTRACT_CHARS,
  );
  const maxTotalChars = normalizeBudget(
    params.maxTotalChars,
    FIRECRAWL_RESEARCH_MAX_TOTAL_CHARS,
  );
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

    const deduped = dedupeAndCap(
      rawResult.papers,
      limit,
      (paper) => paper,
      (paper) => `${paper.primaryId.toLowerCase()}|${paper.url.toLowerCase()}`,
    );
    const papers = boundPapersContextBudget(
      deduped.items,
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
        truncated: deduped.truncated,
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
