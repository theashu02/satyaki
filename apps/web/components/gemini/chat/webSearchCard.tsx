"use client";

import { memo, useState } from "react";
import {
  AlertCircle,
  ChevronRight,
  GraduationCap,
  Sparkles,
  Terminal,
  TriangleExclamationPoint,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/alert";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent } from "@repo/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/collapsible";
import { Skeleton } from "@repo/ui/skeleton";
import { cn } from "@repo/ui/utils";
import {
  safeWebHref,
  sourceDisplayLabel,
  type GeminiWebSearchState,
} from "@/common";
import {
  getWebSearchResultCount,
  resolveWebSearchCardMetadata,
  type WebSearchCardMetadata,
} from "@/lib/gemini/webSearchPresentation";
import { DeveloperSearchResultList } from "./developerSearchResultCard";
import { ResearchPaperList } from "./researchPaperCard";
import {
  WebSearchSourceAvatarStack,
  WebSearchSourceItem,
} from "./webSearchSourceCard";

export { safeWebHref, sourceDisplayLabel };

interface WebSearchCardProps {
  webSearch: GeminiWebSearchState;
  variant?: "panel" | "sheet";
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onClose?: () => void;
  className?: string;
}

function WebSearchSkeletonRows() {
  return (
    <div className="space-y-3 px-2.5 py-2">
      {[0, 1, 2].map((slot) => (
        <div key={slot} className="space-y-2 py-1">
          <div className="flex items-center gap-2">
            <Skeleton className="size-4.5 rounded-full bg-gemini-surface-hover" />
            <Skeleton className="h-3 w-24 rounded bg-gemini-surface-hover" />
          </div>
          <Skeleton className="h-3.5 w-4/5 rounded bg-gemini-surface-hover" />
          <Skeleton className="h-2.5 w-full rounded bg-gemini-surface-hover/80" />
          <Skeleton className="h-2.5 w-5/6 rounded bg-gemini-surface-hover/70" />
        </div>
      ))}
    </div>
  );
}

function WebSearchPillHeader({
  meta,
  webSearch,
  isExpanded,
  showChevron,
}: {
  meta: WebSearchCardMetadata;
  webSearch: GeminiWebSearchState;
  isExpanded: boolean;
  showChevron: boolean;
}) {
  const showStateBadge = meta.isLoading || meta.isError || meta.isCancelled;
  const countText =
    meta.isScrape || meta.isResearchPaper || meta.isDeveloper
      ? meta.statusBadge
      : webSearch.sources.length > 0
        ? String(webSearch.sources.length)
        : undefined;

  return (
    <>
      <span className="flex min-w-0 items-center gap-2">
        {meta.isLoading ? (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 animate-pulse rounded-full bg-gemini-accent"
          />
        ) : meta.isError ? (
          <AlertCircle
            aria-hidden="true"
            className="size-3.5 shrink-0 text-gemini-brand-red"
          />
        ) : meta.isResearchPaper ? (
          <GraduationCap
            aria-hidden="true"
            className="size-3.5 shrink-0 text-gemini-accent"
          />
        ) : meta.isDeveloper ? (
          <Terminal
            aria-hidden="true"
            className="size-3.5 shrink-0 text-gemini-accent"
          />
        ) : null}

        <span className="truncate text-[13.5px] font-medium tracking-tight text-gemini-text-muted transition-colors duration-150 group-hover/header:text-gemini-text motion-reduce:transition-none">
          {meta.heading}
        </span>

        {meta.modeLabel ? (
          <Badge
            variant="secondary"
            className="h-4.5 rounded-xl border-0 bg-gemini-surface/75 px-1.5 text-[10.5px] text-gemini-text-subtle tracking-wider"
          >
            {meta.modeLabel}
          </Badge>
        ) : null}

        {showStateBadge ? (
          <Badge
            variant="secondary"
            className={cn(
              "h-4.5 rounded-xl border-0 px-1.5 text-[10.5px] font-medium",
              meta.isError
                ? "bg-gemini-brand-red/15 text-gemini-brand-red"
                : meta.isLoading
                  ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                  : "bg-gemini-surface text-gemini-text-muted",
            )}
          >
            {meta.statusBadge}
          </Badge>
        ) : null}
      </span>

      <span className="flex shrink-0 items-center gap-2.5">
        <WebSearchSourceAvatarStack sources={webSearch.sources} />

        {!showStateBadge && countText ? (
          <span className="text-[13px] font-medium tabular-nums text-gemini-text-muted">
            {countText}
          </span>
        ) : null}

        {showChevron ? (
          <ChevronRight
            className={cn(
              "size-4 shrink-0 text-gemini-text-subtle transition-transform duration-150 ease-out group-hover/header:text-gemini-text motion-reduce:transition-none",
              isExpanded && "rotate-90",
            )}
          />
        ) : null}
      </span>
    </>
  );
}

function WebSearchBodyContent({
  meta,
  webSearch,
  isSheet,
}: {
  meta: WebSearchCardMetadata;
  webSearch: GeminiWebSearchState;
  isSheet: boolean;
}) {
  const hasPapers = Boolean(webSearch.papers && webSearch.papers.length > 0);
  const hasDeveloperResults = Boolean(
    webSearch.developerResults && webSearch.developerResults.length > 0,
  );
  const hasAnyResults =
    hasPapers || hasDeveloperResults || webSearch.sources.length > 0;

  return (
    <CardContent
      className={cn(
        "px-1.5 py-2",
        isSheet && "flex min-h-0 flex-1 flex-col px-2 py-2.5",
      )}
    >
      <div
        className={cn(
          "gemini-scrollbar overflow-y-auto overflow-x-hidden pr-1",
          isSheet ? "min-h-0 flex-1" : "max-h-[min(64dvh,30rem)]",
        )}
      >
        <div className="space-y-2.5">
          {meta.isLoading && !hasAnyResults ? <WebSearchSkeletonRows /> : null}

          {meta.isError ? (
            <div className="px-2.5">
              <Alert
                variant="destructive"
                className="border-gemini-brand-red/35 bg-gemini-brand-red/10 text-gemini-text"
              >
                <AlertCircle />
                <AlertTitle className="text-gemini-text">
                  {meta.errorTitle}
                </AlertTitle>
                <AlertDescription className="text-gemini-text-muted">
                  {webSearch.error ?? meta.errorFallback}
                </AlertDescription>
              </Alert>
            </div>
          ) : meta.isCancelled ? (
            <p className="px-2.5 py-1 text-xs text-gemini-text-muted">
              {meta.cancelledMessage}
            </p>
          ) : meta.isEmpty ? (
            <p className="flex items-center gap-2 px-2.5 py-2 text-md text-gemini-text-muted">
              <TriangleExclamationPoint
                aria-hidden="true"
                className="size-4 shrink-0 text-gemini-accent"
                strokeWidth={2}
              />
              <span>{meta.emptyLabel}</span>
            </p>
          ) : null}

          {webSearch.answer?.trim() ? (
            <div className="mx-2 flex items-start gap-2 rounded-lg border border-gemini-border/60 bg-gemini-bg/60 px-3 py-2.5 text-xs leading-relaxed text-gemini-text-muted">
              <Sparkles
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0 text-gemini-accent"
              />
              <p>{webSearch.answer}</p>
            </div>
          ) : null}

          {hasPapers && webSearch.papers ? (
            <ResearchPaperList papers={webSearch.papers} />
          ) : hasDeveloperResults && webSearch.developerResults ? (
            <DeveloperSearchResultList items={webSearch.developerResults} />
          ) : webSearch.sources.length > 0 ? (
            <ol className="flex flex-col gap-0.5">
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
            <p className="px-2.5 pt-1 text-[11px] text-gemini-text-subtle">
              {meta.truncatedMessage}
            </p>
          ) : null}
          {webSearch.partial ? (
            <p className="px-2.5 pt-1 text-[11px] text-gemini-text-subtle">
              The provider could not complete the search; these results may be
              incomplete.
            </p>
          ) : null}
        </div>
      </div>
    </CardContent>
  );
}

export const WebSearchCard = memo(function WebSearchCard({
  webSearch,
  variant = "panel",
  expanded: controlledExpanded,
  defaultExpanded = true,
  onExpandedChange,
  onClose,
  className,
}: WebSearchCardProps) {
  const [uncontrolledExpanded, setUncontrolledExpanded] =
    useState(defaultExpanded);
  const currentResultCount = getWebSearchResultCount(webSearch);
  const [prevSourceCount, setPrevSourceCount] = useState(currentResultCount);
  if (currentResultCount !== prevSourceCount) {
    const hadNoSources = prevSourceCount === 0;
    setPrevSourceCount(currentResultCount);
    if (
      hadNoSources &&
      currentResultCount > 0 &&
      controlledExpanded === undefined
    ) {
      setUncontrolledExpanded(true);
    }
  }

  const isSheet = variant === "sheet";
  const isExpanded = isSheet
    ? true
    : (controlledExpanded ?? uncontrolledExpanded);

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSheet) return;
    if (controlledExpanded === undefined) {
      setUncontrolledExpanded(nextOpen);
    }
    onExpandedChange?.(nextOpen);
  };

  const meta = resolveWebSearchCardMetadata(webSearch);
  const isCollapsible = !isSheet && meta.hasBodyContent;

  if (isSheet) {
    return (
      <section
        data-slot="card"
        data-web-status={webSearch.status}
        aria-label={meta.accessibleTitle}
        className={cn("flex h-full flex-col text-gemini-text", className)}
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-2.5 border-b border-gemini-border/60 px-4">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <WebSearchPillHeader
              meta={meta}
              webSearch={webSearch}
              isExpanded
              showChevron={false}
            />
          </div>
          {onClose ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Close sources"
              className="shrink-0 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
        {meta.hasBodyContent ? (
          <WebSearchBodyContent meta={meta} webSearch={webSearch} isSheet />
        ) : null}
      </section>
    );
  }

  return (
    <Collapsible open={isExpanded} onOpenChange={handleOpenChange}>
      <section
        aria-label={meta.accessibleTitle}
        className={cn("flex flex-col", className)}
      >
        {isCollapsible ? (
          <CollapsibleTrigger
            render={
              <Button
                variant="ghost"
                className={cn(
                  "group/header flex h-auto w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-gemini-border bg-gemini-composer px-4 py-2.5 text-left font-normal shadow-xs transition-none hover:bg-gemini-surface-hover/55 active:translate-y-0!",
                  meta.isError &&
                    "border-gemini-brand-red/35 bg-gemini-brand-red/8",
                )}
              />
            }
          >
            <WebSearchPillHeader
              meta={meta}
              webSearch={webSearch}
              isExpanded={isExpanded}
              showChevron
            />
          </CollapsibleTrigger>
        ) : (
          <div
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border border-gemini-border bg-gemini-composer px-4 py-2.5 shadow-xs",
              meta.isError &&
                "border-gemini-brand-red/35 bg-gemini-brand-red/8",
            )}
          >
            <WebSearchPillHeader
              meta={meta}
              webSearch={webSearch}
              isExpanded={isExpanded}
              showChevron={false}
            />
          </div>
        )}

        {meta.hasBodyContent ? (
          <CollapsibleContent className="mt-2">
            <Card
              className={cn(
                "gap-0 rounded-2xl border border-gemini-border bg-gemini-composer py-0 text-gemini-text shadow-xs ring-0",
                meta.isError &&
                  "border-gemini-brand-red/35 bg-gemini-brand-red/8",
              )}
            >
              <WebSearchBodyContent
                meta={meta}
                webSearch={webSearch}
                isSheet={false}
              />
            </Card>
          </CollapsibleContent>
        ) : null}
      </section>
    </Collapsible>
  );
});
