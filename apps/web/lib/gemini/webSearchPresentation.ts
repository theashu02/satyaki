import type { WebSearchSource } from "@satyaki/types";
import {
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
    webSearch.sources.length > 0 ||
    (webSearch.status !== "preparing" && webSearch.status !== "searching")
  );
}

export interface WebSearchCardMetadata {
  readonly isScrape: boolean;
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
  isScrape: boolean,
): string {
  if (status === "preparing") {
    return isScrape ? "Preparing website scrape..." : "Preparing web search...";
  }
  if (status === "searching") {
    return isScrape ? "Scraping website..." : "Searching the web...";
  }
  if (status === "error") {
    return isScrape ? "Website scrape failed" : "Web search failed";
  }
  if (status === "cancelled") {
    return isScrape ? "Website scrape stopped" : "Web search stopped";
  }
  return isScrape ? "Scraped website" : "Searched the web";
}

function getStatusBadgeLabel(params: {
  isLoading: boolean;
  isError: boolean;
  isCancelled: boolean;
  isEmpty: boolean;
  isScrape: boolean;
  sourceCount: number;
}): string {
  if (params.isLoading) return "Live";
  if (params.isError) return "Error";
  if (params.isCancelled) return "Stopped";
  if (params.isEmpty) return "No results";
  return formatWebSourceCountLabel(params.sourceCount, params.isScrape);
}

export function resolveWebSearchCardMetadata(
  webSearch: GeminiWebSearchState,
): WebSearchCardMetadata {
  const isScrape = webSearch.provider === "firecrawl";
  const isLoading =
    webSearch.status === "preparing" || webSearch.status === "searching";
  const isError = webSearch.status === "error";
  const isCancelled = webSearch.status === "cancelled";
  const isEmpty =
    webSearch.status === "empty" ||
    (webSearch.status === "done" &&
      webSearch.sources.length === 0 &&
      !webSearch.answer?.trim());

  const accessibleTitle = getAccessibleStatusTitle(webSearch.status, isScrape);

  return {
    isScrape,
    isLoading,
    isError,
    isCancelled,
    isEmpty,
    heading: "RealTime Sources",
    accessibleTitle,
    statusBadge: getStatusBadgeLabel({
      isLoading,
      isError,
      isCancelled,
      isEmpty,
      isScrape,
      sourceCount: webSearch.sources.length,
    }),
    errorTitle: isScrape ? "Website scrape failed" : "Web search failed",
    errorFallback: isScrape
      ? "Website scrape failed."
      : "Web search request failed.",
    cancelledMessage: isScrape
      ? "Website scrape stopped before results completed."
      : "Search stopped before results completed.",
    modeLabel: webSearch.mode
      ? getWebSearchModeLabel(webSearch.mode)
      : undefined,
    hasBodyContent:
      isLoading ||
      webSearch.queries.length > 0 ||
      webSearch.sources.length > 0 ||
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
  if (meta.isEmpty) return "No sources";
  if (webSearch.sources.length > 0) {
    return `${meta.heading} · ${webSearch.sources.length}`;
  }
  return meta.heading;
}
