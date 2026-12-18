import type { WebSearchSource } from "@satyaki/types";
import {
  FIRECRAWL_RESEARCH_PROVIDER,
  formatWebSourceCountLabel,
  getWebSearchModeLabel,
  parseSourceUrlMeta,
  type GeminiWebSearchState,
} from "@/common";

export function isDisplayableWebSearchState(
  webSearch?: GeminiWebSearchState | null,
): webSearch is GeminiWebSearchState {
  if (!webSearch) return false;
  return (
    getWebSearchResultCount(webSearch) > 0 ||
    (webSearch.status !== "preparing" && webSearch.status !== "searching")
  );
}

export function isResearchPaperSearchState(
  webSearch: GeminiWebSearchState,
): boolean {
  return (
    webSearch.provider === FIRECRAWL_RESEARCH_PROVIDER ||
    (webSearch.papers?.length ?? 0) > 0
  );
}

export function getWebSearchResultCount(
  webSearch: GeminiWebSearchState,
): number {
  if (isResearchPaperSearchState(webSearch)) {
    return webSearch.papers?.length || webSearch.sources.length;
  }
  return webSearch.sources.length;
}

export interface WebSearchCardMetadata {
  readonly isScrape: boolean;
  readonly isResearchPaper: boolean;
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
  readonly modeLabel?: string;
  readonly hasBodyContent: boolean;
}

function getAccessibleStatusTitle(
  status: GeminiWebSearchState["status"],
  kind: "web" | "scrape" | "research",
): string {
  if (status === "preparing") {
    if (kind === "research") return "Preparing research paper search...";
    return kind === "scrape"
      ? "Preparing website scrape..."
      : "Preparing web search...";
  }
  if (status === "searching") {
    if (kind === "research") return "Searching research papers...";
    return kind === "scrape" ? "Scraping website..." : "Searching the web...";
  }
  if (status === "error") {
    if (kind === "research") return "Research paper search failed";
    return kind === "scrape" ? "Website scrape failed" : "Web search failed";
  }
  if (status === "cancelled") {
    if (kind === "research") return "Research paper search stopped";
    return kind === "scrape" ? "Website scrape stopped" : "Web search stopped";
  }
  if (kind === "research") return "Searched research papers";
  return kind === "scrape" ? "Scraped website" : "Searched the web";
}

function getStatusBadgeLabel(params: {
  isLoading: boolean;
  isError: boolean;
  isCancelled: boolean;
  isEmpty: boolean;
  kind: "web" | "scrape" | "research";
  sourceCount: number;
}): string {
  if (params.isLoading) return "Live";
  if (params.isError) return "Error";
  if (params.isCancelled) return "Stopped";
  if (params.isEmpty) return "No results";
  return formatWebSourceCountLabel(params.sourceCount, params.kind);
}

export function resolveWebSearchCardMetadata(
  webSearch: GeminiWebSearchState,
): WebSearchCardMetadata {
  const isResearchPaper = isResearchPaperSearchState(webSearch);
  const isScrape = !isResearchPaper && webSearch.provider === "firecrawl";
  const kind: "web" | "scrape" | "research" = isResearchPaper
    ? "research"
    : isScrape
      ? "scrape"
      : "web";
  const resultCount = getWebSearchResultCount(webSearch);
  const isLoading =
    webSearch.status === "preparing" || webSearch.status === "searching";
  const isError = webSearch.status === "error";
  const isCancelled = webSearch.status === "cancelled";
  const isEmpty =
    webSearch.status === "empty" ||
    (webSearch.status === "done" &&
      resultCount === 0 &&
      !webSearch.answer?.trim());

  const accessibleTitle = getAccessibleStatusTitle(webSearch.status, kind);

  return {
    isScrape,
    isResearchPaper,
    isLoading,
    isError,
    isCancelled,
    isEmpty,
    heading: isResearchPaper ? "Research Papers" : "RealTime Sources",
    accessibleTitle,
    statusBadge: getStatusBadgeLabel({
      isLoading,
      isError,
      isCancelled,
      isEmpty,
      kind,
      sourceCount: resultCount,
    }),
    errorTitle: isResearchPaper
      ? "Research paper search failed"
      : isScrape
        ? "Website scrape failed"
        : "Web search failed",
    errorFallback: isResearchPaper
      ? "Research paper search failed."
      : isScrape
        ? "Website scrape failed."
        : "Web search request failed.",
    cancelledMessage: isResearchPaper
      ? "Research paper search stopped before results completed."
      : isScrape
        ? "Website scrape stopped before results completed."
        : "Search stopped before results completed.",
    modeLabel: webSearch.mode
      ? getWebSearchModeLabel(webSearch.mode)
      : undefined,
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
): string {
  const meta = resolveWebSearchCardMetadata(webSearch);
  if (meta.isError) return meta.errorTitle;
  if (meta.isCancelled) return meta.accessibleTitle;
  if (meta.isEmpty) {
    return meta.isResearchPaper ? "No papers found" : "No sources";
  }
  const count = getWebSearchResultCount(webSearch);
  if (count > 0) {
    return `${meta.heading} · ${count}`;
  }
  return meta.heading;
}
