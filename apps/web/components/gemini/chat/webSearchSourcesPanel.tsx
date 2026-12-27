"use client";

import { memo, useEffect } from "react";
import {
  AlertCircle,
  Globe,
  GraduationCap,
  PanelRight,
  Terminal,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { cn } from "@repo/ui/utils";
import type { GeminiWebSearchState } from "@/common";
import {
  getWebSearchTriggerLabel,
  resolveWebSearchCardMetadata,
} from "@/lib/gemini/webSearchPresentation";
import {
  openSourcesForMessage,
  selectActiveSourcesMessageId,
  selectIsWorkspaceSidePanelOpen,
  selectMessageEffectiveWebSearch,
  setMobileSourcesSheetOpen,
  setSourcesPanelCollapsed,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { WEB_SEARCH_PANEL_STYLES as s } from "@/css/chat.styles";
import { useIsDesktopViewport } from "../shared/resizableSidePanel";
import { WebSearchCard } from "./webSearchCard";
import { WebSearchSourceAvatarStack } from "./webSearchSourceCard";

function isDesktopViewportNow(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(min-width: 1024px)").matches;
}

export const WebSearchSourcesTriggerChip = memo(
  function WebSearchSourcesTriggerChip({
    messageId,
    webSearch,
    className,
  }: {
    messageId: string;
    webSearch: GeminiWebSearchState;
    className?: string;
  }) {
    const dispatch = useAppDispatch();
    const isWorkspacePanelOpen = useAppSelector(selectIsWorkspaceSidePanelOpen);
    const isFocusedMessage = useAppSelector(
      (state) => selectActiveSourcesMessageId(state) === messageId,
    );
    const isFocusedInDesktopRail = !isWorkspacePanelOpen && isFocusedMessage;

    const meta = resolveWebSearchCardMetadata(webSearch);
    const label = getWebSearchTriggerLabel(webSearch, meta);

    return (
      <div className={cn(s.triggerWrap, isFocusedInDesktopRail && s.triggerHiddenDesktop, className)}>
        <Button
          variant="outline"
          size="xs"
          aria-label={`View ${label}`}
          onClick={() => {
            dispatch(
              openSourcesForMessage({
                messageId,
                openSheet: !isDesktopViewportNow() || isWorkspacePanelOpen,
              }),
            );
          }}
          className={cn(s.triggerBtn, meta.isError && s.triggerBtnError)}
        >
          {meta.isError ? (
            <AlertCircle className={s.icon} aria-hidden="true" />
          ) : meta.isResearchPaper ? (
            <GraduationCap className={s.accentIcon} aria-hidden="true" />
          ) : meta.isDeveloper ? (
            <Terminal className={s.accentIcon} aria-hidden="true" />
          ) : webSearch.sources.length > 0 ? (
            <WebSearchSourceAvatarStack
              sources={webSearch.sources}
              sizeClassName="size-4"
              ringClassName="ring-1 ring-gemini-bg"
            />
          ) : (
            <Globe className={s.icon} aria-hidden="true" />
          )}

          <span>{label}</span>
          <PanelRight className={s.panelIcon} aria-hidden="true" />
        </Button>
      </div>
    );
  },
);

export const WebSearchRightPanel = memo(function WebSearchRightPanel() {
  const dispatch = useAppDispatch();
  const isDesktop = useIsDesktopViewport();
  const targetMessageId = useAppSelector(selectActiveSourcesMessageId);
  const webSearch = useAppSelector((state) =>
    targetMessageId
      ? selectMessageEffectiveWebSearch(state, targetMessageId)
      : null,
  );
  const isSidePanelOpen = useAppSelector(selectIsWorkspaceSidePanelOpen);
  const isCollapsed = useAppSelector(
    (state) => state.workspaceUi.isSourcesPanelCollapsed,
  );
  const isSheetOpen = useAppSelector(
    (state) => state.workspaceUi.isMobileSourcesSheetOpen,
  );

  useEffect(() => {
    if (isDesktop && !isSidePanelOpen && isSheetOpen) {
      dispatch(setMobileSourcesSheetOpen(false));
    }
  }, [dispatch, isDesktop, isSheetOpen, isSidePanelOpen]);

  if (!targetMessageId || !webSearch) {
    return null;
  }

  return (
    <>
      {!isSidePanelOpen ? (
        <aside
          key={targetMessageId}
          aria-label="Sources panel"
          className={s.aside}
        >
          <WebSearchCard
            webSearch={webSearch}
            expanded={!isCollapsed}
            onExpandedChange={(expanded) =>
              dispatch(setSourcesPanelCollapsed(!expanded))
            }
          />
        </aside>
      ) : null}

      {isSheetOpen ? (
        <Sheet
          open
          onOpenChange={(open) => dispatch(setMobileSourcesSheetOpen(open))}
        >
          <SheetContent
            side="right"
            showCloseButton={false}
            className={s.sheetContent}
          >
            <SheetTitle className={s.srOnly}>Sources</SheetTitle>
            <WebSearchCard
              webSearch={webSearch}
              variant="sheet"
              onClose={() => dispatch(setMobileSourcesSheetOpen(false))}
            />
          </SheetContent>
        </Sheet>
      ) : null}
    </>
  );
});
