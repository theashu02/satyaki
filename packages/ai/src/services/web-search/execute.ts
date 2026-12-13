import type { WebSearchResultData } from "@satyaki/types";
import { createLinkedTimeoutSignal } from "../../common/async/linked-timeout.js";
import {
  WEB_SEARCH_MAX_QUERIES,
  WEB_SEARCH_MAX_RESULTS,
  WEB_SEARCH_TIMEOUT_MS,
} from "./config.js";
import { WebSearchError } from "./errors.js";
import { parseSearchQueries } from "./query.js";
import type {
  ParallelSearchMode,
  WebSearchProvider,
  WebSearchProviderResult,
} from "./types.js";

function capSources(
  result: WebSearchProviderResult,
  maxResults: number,
): WebSearchProviderResult {
  if (result.sources.length <= maxResults) {
    return result;
  }
  return {
    ...result,
    sources: result.sources.slice(0, maxResults),
    truncated: true,
  };
}

export async function executeWebSearch(params: {
  queries: readonly string[];
  objective?: string;
  mode?: ParallelSearchMode;
  provider: WebSearchProvider;
  maxResults?: number;
  maxQueries?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<WebSearchResultData> {
  const maxResults = params.maxResults ?? WEB_SEARCH_MAX_RESULTS;
  const maxQueries = params.maxQueries ?? WEB_SEARCH_MAX_QUERIES;
  const timeoutMs = params.timeoutMs ?? WEB_SEARCH_TIMEOUT_MS;
  const queries = parseSearchQueries(params.queries, maxQueries);

  const { signal, cleanup } = createLinkedTimeoutSignal(
    timeoutMs,
    params.signal,
    "Web search timed out.",
  );
  try {
    if (signal.aborted) {
      throw new WebSearchError("Web search aborted", "WEB_ABORTED", {
        cause: signal.reason,
      });
    }
    const result = capSources(
      await params.provider.search(
        {
          query: queries[0]!,
          queries,
          ...(params.objective ? { objective: params.objective } : {}),
          ...(params.mode ? { mode: params.mode } : {}),
          maxResults,
        },
        signal,
      ),
      maxResults,
    );

    return {
      queries,
      sources: [...result.sources],
      truncated: result.truncated,
      ...(result.content ? { answer: result.content } : {}),
      provider: params.provider.id,
      ...(params.mode ? { mode: params.mode } : {}),
    };
  } finally {
    cleanup();
  }
}
