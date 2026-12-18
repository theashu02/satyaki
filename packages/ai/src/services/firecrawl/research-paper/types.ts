import {
  RESEARCH_PAPER_PROVIDER_ID,
  type ResearchPaperIds,
  type ResearchPaperItem,
  type WebSearchResultData,
} from "@satyaki/types";

export const FIRECRAWL_RESEARCH_PROVIDER_ID = RESEARCH_PAPER_PROVIDER_ID;
export const FIRECRAWL_RESEARCH_DEFAULT_K = 10;
export const FIRECRAWL_RESEARCH_MAX_K = 20;
export const FIRECRAWL_RESEARCH_MAX_ABSTRACT_CHARS = 1_600;
export const FIRECRAWL_RESEARCH_MAX_TOTAL_CHARS = 14_000;
export const FIRECRAWL_RESEARCH_SNIPPET_MAX_CHARS = 320;
export const FIRECRAWL_RESEARCH_MAX_AUTHORS = 25;

export type FirecrawlResearchFetchFn = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface FirecrawlResearchPaperRawItem {
  readonly paperId?: string;
  readonly primaryId?: string;
  readonly ids?: ResearchPaperIds | Record<string, unknown>;
  readonly title?: string;
  readonly abstract?: string;
  readonly fullTextLicensed?: boolean;
  readonly authors?: readonly unknown[];
  readonly createdDate?: string;
  readonly updateDate?: string;
  readonly score?: number;
  readonly url?: string;
}

export interface FirecrawlResearchPapersApiResponse {
  readonly success?: boolean;
  readonly partial?: boolean;
  readonly results?: readonly FirecrawlResearchPaperRawItem[];
  readonly requestId?: string;
  readonly latencyMs?: number;
  readonly error?: string;
  readonly message?: string;
  readonly detail?: string;
  readonly title?: string;
  readonly data?: {
    readonly results?: readonly FirecrawlResearchPaperRawItem[];
    readonly indexes?: {
      readonly research?: {
        readonly results?: readonly FirecrawlResearchPaperRawItem[];
        readonly requestId?: string;
        readonly latencyMs?: number;
      };
    };
  };
  readonly creditsUsed?: number;
}

export interface FirecrawlResearchPaperSearchRequest {
  readonly query: string;
  readonly k?: number;
}

export interface FirecrawlResearchPaperProviderResult {
  readonly papers: ResearchPaperItem[];
  readonly partial?: boolean;
  readonly requestId?: string;
  readonly latencyMs?: number;
}

export interface FirecrawlResearchPaperProvider {
  readonly id: string;
  available(): boolean;
  searchPapers(
    request: FirecrawlResearchPaperSearchRequest,
    signal?: AbortSignal,
  ): Promise<FirecrawlResearchPaperProviderResult>;
}

export interface FirecrawlResearchPaperSearchResult {
  readonly query: string;
  readonly papers: ResearchPaperItem[];
  readonly requestId?: string;
  readonly latencyMs?: number;
  readonly resultData: WebSearchResultData;
}
