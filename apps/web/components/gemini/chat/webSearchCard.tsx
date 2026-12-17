"use client";

import { memo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  Globe,
  Search,
  Slash,
  Sparkles,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import {
  formatWebSourceCountLabel,
  getWebSearchModeLabel,
  safeWebHref,
  sourceDisplayLabel,
  type GeminiWebSearchState,
} from "@/common";
import { WebSearchSourceItem } from "./webSearchSourceCard";

export { safeWebHref, sourceDisplayLabel };

interface WebSearchCardProps {
  webSearch: GeminiWebSearchState;
  className?: string;
}

function getCardHeaderTitle(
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

function getCardStatusPill(params: {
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

export const WebSearchCard = memo(function WebSearchCard({
  webSearch,
  className,
}: WebSearchCardProps) {
  const [expanded, setExpanded] = useState(true);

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

  const headerTitle = getCardHeaderTitle(webSearch.status, isScrape);
  const statusPill = getCardStatusPill({
    isLoading,
    isError,
    isCancelled,
    isEmpty,
    isScrape,
    sourceCount: webSearch.sources.length,
  });

  const modeLabel = webSearch.mode
    ? getWebSearchModeLabel(webSearch.mode)
    : undefined;

  const hasBodyContent =
    isLoading ||
    webSearch.queries.length > 0 ||
    webSearch.sources.length > 0 ||
    Boolean(webSearch.answer?.trim()) ||
    isEmpty ||
    isError ||
    isCancelled;

  return (
    <section
      aria-label={isScrape ? "Scraped website details" : "Web search details"}
      data-web-status={webSearch.status}
      className={cn(
        "mb-4 overflow-hidden rounded-2xl border shadow-xs backdrop-blur-sm transition-colors",
        isError
          ? "border-gemini-brand-red/35 bg-gemini-brand-red/8"
          : "border-gemini-border/80 bg-linear-to-b from-gemini-surface/90 to-gemini-surface/55",
        className,
      )}
    >
      <button
        type="button"
        aria-expanded={hasBodyContent ? expanded : undefined}
        onClick={() => {
          if (hasBodyContent) {
            setExpanded((prev) => !prev);
          }
        }}
        className={cn(
          "flex w-full items-center justify-between gap-2.5 px-4 py-3 text-left text-xs transition-colors",
          hasBodyContent && "hover:bg-gemini-surface-hover/55",
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {isError ? (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gemini-brand-red/15 text-gemini-brand-red">
              <AlertCircle className="size-3.5" />
            </span>
          ) : isCancelled ? (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gemini-surface-hover text-gemini-text-subtle">
              <Slash className="size-3.5" />
            </span>
          ) : (
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full bg-gemini-accent/12 text-gemini-accent",
                isLoading && "animate-pulse",
              )}
            >
              <Globe className="size-3.5" />
            </span>
          )}

          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-[13px] font-medium text-gemini-text">
                {headerTitle}
              </span>
              {modeLabel ? (
                <Badge
                  variant="outline"
                  className="h-4.5 border-gemini-border/80 bg-gemini-bg/70 px-1.5 text-[10px] font-medium text-gemini-text-muted"
                >
                  {modeLabel}
                </Badge>
              ) : null}
            </span>
            {webSearch.queries.length > 0 ? (
              <span className="mt-0.5 hidden truncate text-[11px] text-gemini-text-subtle sm:block">
                {webSearch.queries.join(" · ")}
              </span>
            ) : null}
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2">
          <Badge
            variant="secondary"
            className={cn(
              "h-5.5 px-2.5 text-[11px] font-medium",
              isError
                ? "bg-gemini-brand-red/15 text-gemini-brand-red"
                : isLoading
                  ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                  : "bg-gemini-bg/80 text-gemini-text-muted",
            )}
          >
            {isLoading ? (
              <span className="mr-1.5 inline-block size-1.5 animate-pulse rounded-full bg-gemini-accent" />
            ) : null}
            {statusPill}
          </Badge>
          {hasBodyContent ? (
            <ChevronDown
              className={cn(
                "size-4 text-gemini-text-muted transition-transform",
                expanded && "rotate-180",
              )}
            />
          ) : null}
        </span>
      </button>

      {hasBodyContent && expanded ? (
        <div className="space-y-3 border-t border-gemini-border/60 px-4 py-3.5">
          {webSearch.queries.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {webSearch.queries.map((query) => (
                <Badge
                  key={query}
                  variant="outline"
                  className="h-5.5 max-w-full gap-1.5 rounded-full border-gemini-border/70 bg-gemini-bg/75 px-2.5 text-[11px] font-normal text-gemini-text-muted"
                >
                  <Search className="size-2.5 shrink-0 text-gemini-accent" />
                  <span className="truncate">{query}</span>
                </Badge>
              ))}
            </div>
          ) : null}

          {isLoading && webSearch.sources.length === 0 ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[0, 1].map((slot) => (
                <div
                  key={slot}
                  className="animate-pulse rounded-xl border border-gemini-border/60 bg-gemini-bg/55 p-3"
                >
                  <div className="h-3 w-24 rounded bg-gemini-surface-hover" />
                  <div className="mt-2 h-3.5 w-4/5 rounded bg-gemini-surface-hover" />
                  <div className="mt-2 h-2.5 w-full rounded bg-gemini-surface-hover/80" />
                </div>
              ))}
            </div>
          ) : null}

          {isError ? (
            <div
              role="alert"
              className="rounded-xl border border-gemini-brand-red/30 bg-gemini-brand-red/10 px-3 py-2 text-xs leading-relaxed text-gemini-text"
            >
              {webSearch.error ??
                (isScrape
                  ? "Website scrape failed."
                  : "Web search request failed.")}
            </div>
          ) : isCancelled ? (
            <p className="text-xs text-gemini-text-muted">
              {isScrape
                ? "Website scrape stopped before results completed."
                : "Search stopped before results completed."}
            </p>
          ) : isEmpty ? (
            <p className="text-xs text-gemini-text-muted">No results found.</p>
          ) : null}

          {webSearch.answer?.trim() ? (
            <div className="flex items-start gap-2 rounded-xl border border-gemini-border/60 bg-gemini-bg/65 px-3 py-2.5 text-xs leading-relaxed text-gemini-text-muted">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-gemini-accent" />
              <p>{webSearch.answer}</p>
            </div>
          ) : null}

          {webSearch.sources.length > 0 ? (
            <ol className="gemini-scrollbar grid max-h-80 grid-cols-1 gap-2.5 overflow-y-auto pr-1 text-xs sm:grid-cols-2">
              {webSearch.sources.map((source, index) => (
                <WebSearchSourceItem
                  key={`${source.url}-${index}`}
                  source={source}
                  index={index}
                />
              ))}
            </ol>
          ) : null}

          {webSearch.truncated ? (
            <p className="text-[11px] text-gemini-text-subtle">
              Source list truncated to the top {webSearch.sources.length}{" "}
              results.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
});
