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
import { WEB_SEARCH_CARD_STYLES as s } from "@/css/chat.styles";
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
    <div className={s.skeletonWrap}>
      {[0, 1, 2].map((slot) => (
        <div key={slot} className={s.skeletonRow}>
          <div className={s.skeletonTop}>
            <Skeleton className={s.skeletonAvatar} />
            <Skeleton className={s.skeletonHost} />
          </div>
          <Skeleton className={s.skeletonTitle} />
          <Skeleton className={s.skeletonLine1} />
          <Skeleton className={s.skeletonLine2} />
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
      <span className={s.headerLead}>
        {meta.isLoading ? (
          <span aria-hidden="true" className={s.pulseDot} />
        ) : meta.isError ? (
          <AlertCircle aria-hidden="true" className={s.errorIcon} />
        ) : meta.isResearchPaper ? (
          <GraduationCap aria-hidden="true" className={s.accentIcon} />
        ) : meta.isDeveloper ? (
          <Terminal aria-hidden="true" className={s.accentIcon} />
        ) : null}

        <span className={s.heading}>{meta.heading}</span>

        {meta.modeLabel ? (
          <Badge variant="secondary" className={s.modeBadge}>
            {meta.modeLabel}
          </Badge>
        ) : null}

        {showStateBadge ? (
          <Badge
            variant="secondary"
            className={cn(
              s.stateBadgeBase,
              meta.isError
                ? s.stateBadgeError
                : meta.isLoading
                  ? s.stateBadgeLoading
                  : s.stateBadgeIdle,
            )}
          >
            {meta.statusBadge}
          </Badge>
        ) : null}
      </span>

      <span className={s.headerTrail}>
        <WebSearchSourceAvatarStack sources={webSearch.sources} />

        {!showStateBadge && countText ? (
          <span className={s.count}>{countText}</span>
        ) : null}

        {showChevron ? (
          <ChevronRight className={cn(s.chevronBase, isExpanded && s.chevronOpen)} />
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
    <CardContent className={cn(s.bodyBase, isSheet && s.bodySheet)}>
      <div className={cn(s.scrollBase, isSheet ? s.scrollSheet : s.scrollPanel)}>
        <div className={s.stack}>
          {meta.isLoading && !hasAnyResults ? <WebSearchSkeletonRows /> : null}

          {meta.isError ? (
            <div className={s.errorWrap}>
              <Alert variant="destructive" className={s.errorAlert}>
                <AlertCircle />
                <AlertTitle className={s.errorTitle}>{meta.errorTitle}</AlertTitle>
                <AlertDescription className={s.errorDesc}>
                  {webSearch.error ?? meta.errorFallback}
                </AlertDescription>
              </Alert>
            </div>
          ) : meta.isCancelled ? (
            <p className={s.cancelledText}>{meta.cancelledMessage}</p>
          ) : meta.isEmpty ? (
            <p className={s.emptyText}>
              <TriangleExclamationPoint
                aria-hidden="true"
                className={s.emptyIcon}
                strokeWidth={2}
              />
              <span>{meta.emptyLabel}</span>
            </p>
          ) : null}

          {webSearch.answer?.trim() ? (
            <div className={s.answerBox}>
              <Sparkles aria-hidden="true" className={s.answerIcon} />
              <p>{webSearch.answer}</p>
            </div>
          ) : null}

          {hasPapers && webSearch.papers ? (
            <ResearchPaperList papers={webSearch.papers} />
          ) : hasDeveloperResults && webSearch.developerResults ? (
            <DeveloperSearchResultList items={webSearch.developerResults} />
          ) : webSearch.sources.length > 0 ? (
            <ol className={s.sourceList}>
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
            <p className={s.metaNote}>{meta.truncatedMessage}</p>
          ) : null}
          {webSearch.partial ? (
            <p className={s.metaNote}>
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
        className={cn(s.sheetRoot, className)}
      >
        <div className={s.sheetHeader}>
          <div className={s.sheetHeaderInner}>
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
              className={s.sheetCloseBtn}
            >
              <X className={s.sheetCloseIcon} aria-hidden="true" />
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
      <section aria-label={meta.accessibleTitle} className={cn(s.panelRoot, className)}>
        {isCollapsible ? (
          <CollapsibleTrigger
            render={
              <Button
                variant="ghost"
                className={cn(s.triggerBtn, meta.isError && s.errorSurface)}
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
          <div className={cn(s.staticHeader, meta.isError && s.errorSurface)}>
            <WebSearchPillHeader
              meta={meta}
              webSearch={webSearch}
              isExpanded={isExpanded}
              showChevron={false}
            />
          </div>
        )}

        {meta.hasBodyContent ? (
          <CollapsibleContent className={s.collapsibleContent}>
            <Card className={cn(s.card, meta.isError && s.errorSurface)}>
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
