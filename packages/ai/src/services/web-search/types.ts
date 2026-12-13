import type {
  WebSearchMode,
  WebSearchResultData,
  WebSearchSource,
} from "@satyaki/types";
import type {
  SearchParams,
  SearchResult,
} from "parallel-web/resources/top-level";

export type { WebSearchMode, WebSearchResultData, WebSearchSource };

export type ParallelSearchMode = WebSearchMode;

export interface WebSearchProviderRequest {
  readonly query: string;
  readonly queries?: readonly string[];
  readonly objective?: string;
  readonly mode?: ParallelSearchMode;
  readonly maxResults?: number;
}

export interface WebSearchProviderResult {
  readonly content?: string;
  readonly sources: readonly WebSearchSource[];
  readonly truncated: boolean;
}

export interface WebSearchProvider {
  readonly id: string;
  available(): boolean;
  search(
    request: WebSearchProviderRequest,
    signal?: AbortSignal,
  ): Promise<WebSearchProviderResult>;
}

export interface ParallelSearchClient {
  search(
    body: SearchParams,
    options?: { signal?: AbortSignal; timeout?: number },
  ): Promise<SearchResult>;
}
