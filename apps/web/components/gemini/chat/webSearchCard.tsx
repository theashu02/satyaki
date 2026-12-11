"use client";

import { memo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ExternalLink,
  Globe,
  Search,
  Slash,
  Sparkles,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import { getWebSearchModeLabel } from "@/lib/arena/constants";
import type { GeminiWebSearchState } from "@/types/gemini";

/**
 * Allows only `http:` and `https:` destinations for clickable source links,
 * keeping `javascript:`, `data:`, `file:`, and unparseable URLs non-navigable.
 */
export function safeWebHref(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? url
      : undefined;
  } catch {
    return undefined;
  }
}

function cleanReadableText(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*$/g, "$1")
    .replace(/(^|\s)#{1,6}\s+/g, "$1")
    .replace(/\*{1,3}|_{1,2}|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Visible label for a search source: explicit title when non-blank, otherwise
 * URL hostname, falling back to the raw URL when hostname is empty/unparseable.
 */
export function sourceDisplayLabel(url: string, title?: string): string {
  const cleanedTitle = title ? cleanReadableText(title) : "";
  if (cleanedTitle) return cleanedTitle;
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./, "") || url;
  } catch {
    return url;
  }
}

function sourceHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || url;
  } catch {
    return url;
  }
}

interface WebSearchCardProps {
  webSearch: GeminiWebSearchState;
  className?: string;
}

export const WebSearchCard = memo(function WebSearchCard({
  webSearch,
  className,
}: WebSearchCardProps) {
  const [expanded, setExpanded] = useState(true);

  const isLoading =
    webSearch.status === "preparing" || webSearch.status === "searching";
  const isError = webSearch.status === "error";
  const isCancelled = webSearch.status === "cancelled";
  const isEmpty =
    webSearch.status === "empty" ||
    (webSearch.status === "done" &&
      webSearch.sources.length === 0 &&
      !webSearch.answer?.trim());

  const headerTitle =
    webSearch.status === "preparing"
      ? "Preparing web search..."
      : webSearch.status === "searching"
        ? "Searching the web..."
        : isError
          ? "Web search failed"
          : isCancelled
            ? "Web search stopped"
            : "Searched the web";

  const statusPill = isLoading
    ? "Live"
    : isError
      ? "Error"
      : isCancelled
        ? "Stopped"
        : isEmpty
          ? "No results"
          : `${webSearch.sources.length} ${webSearch.sources.length === 1 ? "source" : "sources"}`;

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
      aria-label="Web search details"
      data-web="search"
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
              {webSearch.error ?? "Web search request failed."}
            </div>
          ) : isCancelled ? (
            <p className="text-xs text-gemini-text-muted">
              Search stopped before results completed.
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
              {webSearch.sources.map((source, index) => {
                const href = safeWebHref(source.url);
                const label = sourceDisplayLabel(source.url, source.title);
                const host = sourceHostname(source.url);
                const preview = source.snippet
                  ? cleanReadableText(source.snippet)
                  : "";
                return (
                  <li
                    key={`${source.url}-${index}`}
                    value={index + 1}
                    className="group flex flex-col justify-between rounded-xl border border-gemini-border/70 bg-gemini-bg/75 p-3 transition-colors hover:border-gemini-accent/45 hover:bg-gemini-surface-hover/50"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[10.5px] text-gemini-text-subtle">
                        <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                          <span className="inline-flex size-4 shrink-0 items-center justify-center rounded bg-gemini-surface font-mono text-[10px] text-gemini-text-muted">
                            {index + 1}
                          </span>
                          <span className="truncate">{host}</span>
                        </span>
                        {source.publishedAt ? (
                          <span className="inline-flex shrink-0 items-center gap-1">
                            <Calendar className="size-2.5" />
                            <span>{source.publishedAt}</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1.5">
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-start gap-1 text-[12.5px] leading-snug font-medium text-gemini-accent underline decoration-gemini-accent/35 underline-offset-2 transition-colors hover:decoration-gemini-accent"
                          >
                            <span className="line-clamp-2">{label}</span>
                            <ExternalLink className="mt-0.5 size-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="line-clamp-2 text-[12.5px] leading-snug font-medium text-gemini-text">
                            {label}
                          </span>
                        )}
                      </div>

                      {preview ? (
                        <p className="mt-1.5 line-clamp-3 text-[11.5px] leading-relaxed text-gemini-text-muted">
                          {preview}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}

          {webSearch.truncated ? (
            <p className="text-[11px] text-gemini-text-subtle">
              Source list truncated to the top {webSearch.sources.length} results.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
});
