import type { WebSearchResultData } from "@satyaki/types";
import type { GeminiWebSearchState } from "../types/chat";

export function createCompletedWebSearchState(
  result: WebSearchResultData,
): GeminiWebSearchState {
  const hasResults =
    result.sources.length > 0 ||
    (result.papers?.length ?? 0) > 0 ||
    (result.developerResults?.length ?? 0) > 0 ||
    Boolean(result.answer?.trim());

  return {
    status: hasResults ? "done" : "empty",
    queries: result.queries,
    sources: result.sources,
    ...(result.papers !== undefined ? { papers: result.papers } : {}),
    ...(result.developerResults !== undefined
      ? { developerResults: result.developerResults }
      : {}),
    truncated: result.truncated,
    ...(result.partial !== undefined ? { partial: result.partial } : {}),
    ...(result.answer !== undefined ? { answer: result.answer } : {}),
    ...(result.provider !== undefined ? { provider: result.provider } : {}),
    ...(result.mode !== undefined ? { mode: result.mode } : {}),
  };
}
