"use client";

import type { ReactNode } from "react";
import {
  BookOpen,
  LayoutGrid,
  MessageCircleDashed,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { ZERO_STATE_SUGGESTIONS } from "@/lib/gemini/constants";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectActiveGem } from "@/store/selectors";
import { dismissSuggestion } from "@/store/workspaceUiSlice";
import type { ZeroStateSuggestion } from "@/types/gemini";
import { useCompareStreamActions } from "./arena/compareStreamContext";
import { ChatSparkToggle } from "./chatSparkToggle";
import { GeminiSparkleIcon } from "./geminiIcons";
import { PromptComposer } from "./promptComposer";
import { ArenaMatchupStrip } from "./arena/arenaMatchupStrip";
import { TooltipIconButton } from "./shared/tooltipIconButton";

function renderSuggestionIcon(icon: ZeroStateSuggestion["icon"]): ReactNode {
  const cls = "size-4.5 shrink-0 text-gemini-text-muted";
  switch (icon) {
    case "dynamic":
      return <LayoutGrid className={cls} />;
    case "person":
      return <User className={cls} />;
    case "journal":
      return <BookOpen className={cls} />;
  }
}

export function HomeWelcome() {
  const dispatch = useAppDispatch();
  const { sendPrompt } = useCompareStreamActions();
  const activeGem = useAppSelector(selectActiveGem);
  const isTemporaryMode = useAppSelector(
    (state) => state.workspaceUi.isTemporaryMode,
  );
  const dismissedIds = useAppSelector(
    (state) => state.workspaceUi.dismissedSuggestionIds,
  );

  const visibleSuggestions = ZERO_STATE_SUGGESTIONS.filter(
    (item) => !dismissedIds.includes(item.id),
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-4 pb-3 pt-4 sm:justify-center sm:px-6 sm:pb-10">
      {/* Luminous ambient background glow (lm-glow) */}
      <div
        aria-hidden="true"
        className="lm-glow-backdrop pointer-events-none absolute inset-0"
      />

      {/* Single responsive hero stack (centered on desktop, thumb-friendly bottom composer on mobile) */}
      <div className="relative z-10 mx-auto flex w-full max-w-185 flex-1 flex-col items-center justify-center sm:flex-initial">
        <div className="flex w-full flex-1 flex-col items-center justify-center sm:contents">
          {/* Heading */}
          <div className="animate-gemini-enter order-1 mb-7 text-center sm:mb-8">
            {activeGem ? (
              <div className="flex flex-col items-center gap-3">
                <span
                  className="flex size-10 items-center justify-center rounded-full text-gemini-on-brand"
                  style={{ backgroundColor: activeGem.accentColor }}
                >
                  <Sparkles className="size-5" />
                </span>
                <h1 className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-4xl">
                  {activeGem.name}
                </h1>
                <p className="max-w-md text-sm text-gemini-text-muted">
                  {activeGem.description}
                </p>
              </div>
            ) : isTemporaryMode ? (
              <div className="flex flex-col items-center gap-2">
                <MessageCircleDashed className="size-7 text-gemini-text-muted" />
                <h1 className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[38px]">
                  Temporary chat
                </h1>
                <p className="text-sm text-gemini-text-subtle">
                  This chat won&apos;t appear in your recent history.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <GeminiSparkleIcon className="size-8 sm:hidden" />
                <h1 className="text-[30px] font-normal leading-[1.2] tracking-tight text-gemini-text sm:text-[38px] md:text-[42px]">
                  Where should we start?
                </h1>
              </div>
            )}
          </div>

          {/* Chat / Task Segmented Toggle */}
          <div className="order-2 mb-5 sm:order-3 sm:mb-0 sm:mt-4">
            <ChatSparkToggle />
          </div>

          {/* Dismissible Suggested Prompts (<suggestion-block>) */}
          {!activeGem && visibleSuggestions.length > 0 ? (
            <div
              role="group"
              aria-label="Suggested prompts"
              className="animate-gemini-enter order-3 mt-2 w-full max-w-135 space-y-2 sm:order-4 sm:mt-7"
            >
              {visibleSuggestions.map((suggestion) => (
                <div
                  key={suggestion.id}
                  className="group flex items-center justify-between gap-2 rounded-full border border-gemini-border/70 bg-gemini-surface/85 pl-4 pr-2 transition-colors hover:bg-gemini-surface-hover"
                >
                  <button
                    type="button"
                    onClick={() =>
                      void sendPrompt(
                        suggestion.text,
                        suggestion.toolId ?? null,
                      )
                    }
                    className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left text-sm text-gemini-text"
                  >
                    {renderSuggestionIcon(suggestion.icon)}
                    <span className="truncate">{suggestion.text}</span>
                  </button>
                  <TooltipIconButton
                    tooltip="Dismiss"
                    size="icon-xs"
                    onClick={() => dispatch(dismissSuggestion(suggestion.id))}
                    aria-label="Dismiss suggestion"
                    className="size-7 shrink-0 rounded-full text-gemini-text-subtle opacity-75 transition-opacity hover:bg-foreground/10 hover:text-gemini-text group-hover:opacity-100"
                  >
                    <X className="size-4" />
                  </TooltipIconButton>
                </div>
              ))}
            </div>
          ) : null}

          <ArenaMatchupStrip />
        </div>

        {/* Single mounted PromptComposer: bottom-anchored on mobile, centered below heading on sm+ */}
        <div className="order-4 w-full pt-3 sm:order-2 sm:pt-0">
          <PromptComposer menuPlacement="up" autoFocus />
        </div>
      </div>
    </div>
  );
}
