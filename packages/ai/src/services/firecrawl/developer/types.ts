import {
  DEVELOPER_SEARCH_PROVIDER_ID,
  type DeveloperSearchItem,
} from "@satyaki/types/developer-search";
import type { WebSearchResultData } from "@satyaki/types";

export const FIRECRAWL_DEVELOPER_PROVIDER_ID = DEVELOPER_SEARCH_PROVIDER_ID;
export const FIRECRAWL_DEVELOPER_DEFAULT_K = 10;
export const FIRECRAWL_DEVELOPER_MAX_K = 20;
export const FIRECRAWL_DEVELOPER_MAX_PASSAGES_PER_ITEM = 3;
export const FIRECRAWL_DEVELOPER_MAX_CHARS_PER_ITEM = 2_200;
export const FIRECRAWL_DEVELOPER_MAX_TOTAL_CHARS = 14_000;
export const FIRECRAWL_DEVELOPER_SNIPPET_MAX_CHARS = 320;

export type FirecrawlDeveloperFetchFn = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface FirecrawlDeveloperRawPassage {
  readonly text?: string;
  readonly citation_url?: string;
  readonly truncated?: boolean;
  readonly full_tokens_est?: number;
}

export interface FirecrawlDeveloperRawLicenseObject {
  readonly state?: string;
  readonly spdx_id?: string | null;
}

export interface FirecrawlDeveloperRawItem {
  readonly id?: string;
  readonly url?: string;
  readonly title?: string;
  readonly passages?: readonly FirecrawlDeveloperRawPassage[];
  readonly license?: string | FirecrawlDeveloperRawLicenseObject | null;
}

export interface FirecrawlDeveloperApiResponse {
  readonly success?: boolean;
  readonly partial?: boolean;
  readonly results?: readonly FirecrawlDeveloperRawItem[];
  readonly requestId?: string;
  readonly latencyMs?: number;
  readonly error?: string;
  readonly message?: string;
  readonly detail?: string;
  readonly title?: string;
  readonly data?: {
    readonly results?: readonly FirecrawlDeveloperRawItem[];
    readonly indexes?: {
      readonly developer?: {
        readonly results?: readonly FirecrawlDeveloperRawItem[];
        readonly requestId?: string;
        readonly latencyMs?: number;
      };
    };
  };
  readonly creditsUsed?: number;
}

export interface FirecrawlDeveloperSearchRequest {
  readonly query: string;
  readonly k?: number;
}

export interface FirecrawlDeveloperProviderResult {
  readonly items: DeveloperSearchItem[];
  readonly truncated?: boolean;
  readonly partial?: boolean;
  readonly requestId?: string;
  readonly latencyMs?: number;
}

export interface FirecrawlDeveloperProvider {
  readonly id: string;
  available(): boolean;
  searchDeveloper(
    request: FirecrawlDeveloperSearchRequest,
    signal?: AbortSignal,
  ): Promise<FirecrawlDeveloperProviderResult>;
}

export interface FirecrawlDeveloperSearchResult {
  readonly query: string;
  readonly items: DeveloperSearchItem[];
  readonly requestId?: string;
  readonly latencyMs?: number;
  readonly resultData: WebSearchResultData;
}
