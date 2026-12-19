import {
  DEVELOPER_SEARCH_TOKEN,
  extractDeveloperQuery,
  type DeveloperPassageItem,
  type DeveloperSearchItem,
} from "@satyaki/types/developer-search";
import type { WebSearchSource } from "@satyaki/types";
import { createLinkedTimeoutSignal } from "../../../common/async/linked-timeout.js";
import { WebSearchError } from "../../web-search/errors.js";
import { FIRECRAWL_DEFAULT_TIMEOUT_MS } from "../config.js";
import {
  dedupeAndCap,
  truncateCleanText,
  truncatePreservingMarkdown,
} from "../shared.js";
import {
  clampDeveloperResultCount,
  createAbortedDeveloperSearchError,
} from "./provider.js";
import {
  FIRECRAWL_DEVELOPER_MAX_CHARS_PER_ITEM,
  FIRECRAWL_DEVELOPER_MAX_TOTAL_CHARS,
  FIRECRAWL_DEVELOPER_SNIPPET_MAX_CHARS,
  type FirecrawlDeveloperProvider,
  type FirecrawlDeveloperSearchResult,
} from "./types.js";

function normalizeBudget(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.trunc(value))
    : fallback;
}

function buildDeveloperSourceSnippet(
  item: DeveloperSearchItem,
): string | undefined {
  const firstText = item.passages[0]?.text;
  if (!firstText) return item.license ? `License: ${item.license}` : undefined;
  return truncateCleanText(firstText, FIRECRAWL_DEVELOPER_SNIPPET_MAX_CHARS);
}

function boundDeveloperItemsBudget(
  items: readonly DeveloperSearchItem[],
  maxCharsPerItem: number,
  maxTotalChars: number,
): { items: DeveloperSearchItem[]; truncated: boolean } {
  let remainingTotal = maxTotalChars;
  let truncated = false;
  const bounded: DeveloperSearchItem[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!;
    if (item.passages.length === 0) {
      bounded.push(item);
      continue;
    }
    if (remainingTotal <= 0) {
      truncated = true;
      bounded.push({ ...item, passages: [] });
      continue;
    }

    let itemRemaining = Math.min(maxCharsPerItem, remainingTotal);
    const boundedPassages: DeveloperPassageItem[] = [];

    for (let p = 0; p < item.passages.length; p += 1) {
      if (itemRemaining <= 0) {
        truncated = true;
        break;
      }
      const passage = item.passages[p]!;
      const { text, wasTruncated } = truncatePreservingMarkdown(
        passage.text,
        itemRemaining,
      );
      if (!text) continue;
      if (wasTruncated || passage.truncated) truncated = true;
      itemRemaining -= text.length;
      remainingTotal -= text.length;
      boundedPassages.push({
        ...passage,
        text,
        ...(wasTruncated || passage.truncated ? { truncated: true } : {}),
      });
    }

    bounded.push({
      ...item,
      passages: boundedPassages,
    });
    if (boundedPassages.length < item.passages.length) truncated = true;
  }

  return { items: bounded, truncated };
}

export async function executeFirecrawlDeveloperSearch(params: {
  query: string;
  provider: FirecrawlDeveloperProvider;
  k?: number;
  maxCharsPerItem?: number;
  maxTotalChars?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<FirecrawlDeveloperSearchResult> {
  const cleanQuery = extractDeveloperQuery(params.query);
  if (!cleanQuery) {
    throw new WebSearchError(
      `Please enter a developer topic, library, or query after ${DEVELOPER_SEARCH_TOKEN}.`,
      "WEB_INVALID_ARGS",
    );
  }

  const limit = clampDeveloperResultCount(params.k);
  const maxCharsPerItem = normalizeBudget(
    params.maxCharsPerItem,
    FIRECRAWL_DEVELOPER_MAX_CHARS_PER_ITEM,
  );
  const maxTotalChars = normalizeBudget(
    params.maxTotalChars,
    FIRECRAWL_DEVELOPER_MAX_TOTAL_CHARS,
  );
  const timeoutMs = params.timeoutMs ?? FIRECRAWL_DEFAULT_TIMEOUT_MS;

  const { signal, cleanup } = createLinkedTimeoutSignal(
    timeoutMs,
    params.signal,
    "Developer search timed out.",
  );

  try {
    if (signal.aborted) {
      throw createAbortedDeveloperSearchError(signal.reason);
    }

    const rawResult = await params.provider.searchDeveloper(
      { query: cleanQuery, k: limit },
      signal,
    );

    if (signal.aborted) {
      throw createAbortedDeveloperSearchError(signal.reason);
    }

    const deduped = dedupeAndCap(
      rawResult.items,
      limit,
      (item) => item,
      (item) => item.url.toLowerCase(),
    );
    const bounded = boundDeveloperItemsBudget(
      deduped.items,
      maxCharsPerItem,
      maxTotalChars,
    );
    const { items } = bounded;

    const sources: WebSearchSource[] = new Array(items.length);
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      const snippet = buildDeveloperSourceSnippet(item);
      sources[i] = {
        url: item.url,
        title: item.title,
        ...(snippet ? { snippet } : {}),
      };
    }

    return {
      query: cleanQuery,
      items,
      ...(rawResult.requestId ? { requestId: rawResult.requestId } : {}),
      ...(rawResult.latencyMs !== undefined
        ? { latencyMs: rawResult.latencyMs }
        : {}),
      resultData: {
        queries: [cleanQuery],
        sources,
        developerResults: items,
        truncated:
          rawResult.truncated === true ||
          deduped.truncated ||
          bounded.truncated,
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
