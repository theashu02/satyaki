import type { WebSearchSource } from "@satyaki/types";
import {
  FIRECRAWL_DEVELOPER_PROVIDER,
  FIRECRAWL_RESEARCH_PROVIDER,
  formatWebSourceCountLabel,
  getWebSearchModeLabel,
  parseSourceUrlMeta,
  type GeminiWebSearchState,
} from "@/common";

export type SearchPresentationKind = "web" | "scrape" | "research" | "developer";

interface SearchPresentationCopy {
  readonly heading: string;
  readonly countKind: "web" | "scrape" | "research";
  readonly preparingTitle: string;
  readonly searchingTitle: string;
  readonly doneTitle: string;
  readonly errorTitle: string;
  readonly errorFallback: string;
  readonly cancelledTitle: string;
  readonly cancelledMessage: string;
  readonly emptyLabel: string;
  readonly emptyTriggerLabel: string;
  readonly truncatedMessage: (count: number) => string;
}

const SEARCH_COPY_BY_KIND: Readonly<Record<SearchPresentationKind, SearchPresentationCopy>> = {
  web: {
    heading: "RealTime Sources",
    countKind: "web",
    preparingTitle: "Preparing web search...",
    searchingTitle: "Searching the web...",
    doneTitle: "Searched the web",
    errorTitle: "Web search failed",
    errorFallback: "Web search request failed.",
    cancelledTitle: "Web search stopped",
    cancelledMessage: "Search stopped before results completed.",
    emptyLabel: "No results found.",
    emptyTriggerLabel: "No sources",
    truncatedMessage: (count) => `Source list truncated to the top ${count} results.`,
  },
  scrape: {
    heading: "RealTime Sources",
    countKind: "scrape",
    preparingTitle: "Preparing website scrape...",
    searchingTitle: "Scraping website...",
    doneTitle: "Scraped website",
    errorTitle: "Website scrape failed",
    errorFallback: "Website scrape failed.",
    cancelledTitle: "Website scrape stopped",
    cancelledMessage: "Website scrape stopped before results completed.",
    emptyLabel: "No results found.",
    emptyTriggerLabel: "No sources",
    truncatedMessage: (count) => `Source list truncated to the top ${count} results.`,
  },
  research: {
    heading: "Research Papers",
    countKind: "research",
    preparingTitle: "Preparing research paper search...",
    searchingTitle: "Searching research papers...",
    doneTitle: "Searched research papers",
    errorTitle: "Research paper search failed",
    errorFallback: "Research paper search failed.",
    cancelledTitle: "Research paper search stopped",
    cancelledMessage: "Research paper search stopped before results completed.",
    emptyLabel: "No matching research papers found.",
    emptyTriggerLabel: "No papers found",
    truncatedMessage: (count) => `Paper list truncated to the top ${count} results.`,
  },
  developer: {
    heading: "Developer Sources",
    countKind: "web",
    preparingTitle: "Preparing developer search...",
    searchingTitle: "Searching developer documentation...",
    doneTitle: "Searched developer documentation",
    errorTitle: "Developer search failed",
    errorFallback: "Developer search failed.",
    cancelledTitle: "Developer search stopped",
    cancelledMessage: "Developer search stopped before results completed.",
    emptyLabel: "No matching developer documentation found.",
    emptyTriggerLabel: "No docs found",
    truncatedMessage: () => "Some developer results or excerpts were truncated.",
  },
};

export function isResearchPaperSearchState(webSearch: GeminiWebSearchState): boolean {
  return webSearch.provider === FIRECRAWL_RESEARCH_PROVIDER || (webSearch.papers?.length ?? 0) > 0;
}

export function isDeveloperSearchState(webSearch: GeminiWebSearchState): boolean {
  return (
    webSearch.provider === FIRECRAWL_DEVELOPER_PROVIDER ||
    (webSearch.developerResults?.length ?? 0) > 0
  );
}

export function resolveSearchPresentationKind(
  webSearch: GeminiWebSearchState,
): SearchPresentationKind {
  if (isResearchPaperSearchState(webSearch)) return "research";
  if (isDeveloperSearchState(webSearch)) return "developer";
  if (webSearch.provider === "firecrawl") return "scrape";
  return "web";
}

export function getWebSearchResultCount(webSearch: GeminiWebSearchState): number {
  const kind = resolveSearchPresentationKind(webSearch);
  if (kind === "research") {
    return webSearch.papers?.length || webSearch.sources.length;
  }
  if (kind === "developer") {
    return webSearch.developerResults?.length || webSearch.sources.length;
  }
  return webSearch.sources.length;
}

export function isDisplayableWebSearchState(
  webSearch?: GeminiWebSearchState | null,
): webSearch is GeminiWebSearchState {
  if (!webSearch) return false;
  return (
    getWebSearchResultCount(webSearch) > 0 ||
    (webSearch.status !== "preparing" && webSearch.status !== "searching")
  );
}

export interface WebSearchCardMetadata {
  readonly kind: SearchPresentationKind;
  readonly isScrape: boolean;
  readonly isResearchPaper: boolean;
  readonly isDeveloper: boolean;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly isCancelled: boolean;
  readonly isEmpty: boolean;
  readonly heading: string;
  readonly accessibleTitle: string;
  readonly statusBadge: string;
  readonly errorTitle: string;
  readonly errorFallback: string;
  readonly cancelledMessage: string;
  readonly emptyLabel: string;
  readonly emptyTriggerLabel: string;
  readonly truncatedMessage: string;
  readonly modeLabel?: string;
  readonly hasBodyContent: boolean;
}

const STATUS_TITLE_KEY: Partial<
  Record<GeminiWebSearchState["status"], keyof SearchPresentationCopy>
> = {
  preparing: "preparingTitle",
  searching: "searchingTitle",
  error: "errorTitle",
  cancelled: "cancelledTitle",
};

function getAccessibleStatusTitle(
  status: GeminiWebSearchState["status"],
  copy: SearchPresentationCopy,
): string {
  const key = STATUS_TITLE_KEY[status];
  return key ? (copy[key] as string) : copy.doneTitle;
}

function getStatusBadgeLabel(
  flags: { isLoading: boolean; isError: boolean; isCancelled: boolean; isEmpty: boolean },
  resultCount: number,
  countKind: SearchPresentationCopy["countKind"],
): string {
  if (flags.isLoading) return "Live";
  if (flags.isError) return "Error";
  if (flags.isCancelled) return "Stopped";
  if (flags.isEmpty) return "No results";
  return formatWebSourceCountLabel(resultCount, countKind);
}

export function resolveWebSearchCardMetadata(
  webSearch: GeminiWebSearchState,
): WebSearchCardMetadata {
  const kind = resolveSearchPresentationKind(webSearch);
  const copy = SEARCH_COPY_BY_KIND[kind];
  const resultCount = getWebSearchResultCount(webSearch);
  const isLoading = webSearch.status === "preparing" || webSearch.status === "searching";
  const isError = webSearch.status === "error";
  const isCancelled = webSearch.status === "cancelled";
  const isEmpty =
    webSearch.status === "empty" ||
    (webSearch.status === "done" && resultCount === 0 && !webSearch.answer?.trim());

  const statusBadge = getStatusBadgeLabel(
    { isLoading, isError, isCancelled, isEmpty },
    resultCount,
    copy.countKind,
  );

  return {
    kind,
    isScrape: kind === "scrape",
    isResearchPaper: kind === "research",
    isDeveloper: kind === "developer",
    isLoading,
    isError,
    isCancelled,
    isEmpty,
    heading: copy.heading,
    accessibleTitle: getAccessibleStatusTitle(webSearch.status, copy),
    statusBadge,
    errorTitle: copy.errorTitle,
    errorFallback: copy.errorFallback,
    cancelledMessage: copy.cancelledMessage,
    emptyLabel: copy.emptyLabel,
    emptyTriggerLabel: copy.emptyTriggerLabel,
    truncatedMessage: copy.truncatedMessage(resultCount),
    modeLabel: webSearch.mode ? getWebSearchModeLabel(webSearch.mode) : undefined,
    hasBodyContent:
      isLoading ||
      webSearch.queries.length > 0 ||
      resultCount > 0 ||
      Boolean(webSearch.answer?.trim()) ||
      isEmpty ||
      isError ||
      isCancelled,
  };
}

export interface PreviewSourceFavicon {
  readonly key: string;
  readonly host: string;
  readonly faviconUrl?: string;
}

export function getDistinctPreviewFavicons(
  sources: readonly WebSearchSource[],
  maxCount = 3,
): PreviewSourceFavicon[] {
  const seenHosts = new Set<string>();
  const previews: PreviewSourceFavicon[] = [];

  for (const source of sources) {
    const meta = parseSourceUrlMeta(source.url);
    if (!meta.host || seenHosts.has(meta.host)) continue;
    seenHosts.add(meta.host);
    previews.push({
      key: meta.host,
      host: meta.host,
      ...(meta.faviconUrl ? { faviconUrl: meta.faviconUrl } : {}),
    });
    if (previews.length >= maxCount) break;
  }

  return previews;
}

export function getWebSearchTriggerLabel(
  webSearch: GeminiWebSearchState,
  precomputedMeta?: WebSearchCardMetadata,
): string {
  const meta = precomputedMeta ?? resolveWebSearchCardMetadata(webSearch);
  if (meta.isError) return meta.errorTitle;
  if (meta.isCancelled) return meta.accessibleTitle;
  if (meta.isEmpty) return meta.emptyTriggerLabel;
  const count = getWebSearchResultCount(webSearch);
  if (count > 0) {
    return `${meta.heading} · ${count}`;
  }
  return meta.heading;
}
