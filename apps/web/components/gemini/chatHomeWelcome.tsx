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
import { ZERO_STATE_SUGGESTIONS } from "@/common/config/tools";
import type { ZeroStateSuggestion } from "@/common/types";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectActiveGem } from "@/store/selectors";
import { dismissSuggestion } from "@/store/slices/workspaceUiSlice";
import { useChatStreamActions } from "./chat/chatStreamContext";
import { ChatSparkToggle } from "./chatSparkToggle";
import { PromptComposer } from "./composer/promptComposer";
import { GeminiSparkleIcon } from "./geminiIcons";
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

export function ChatHomeWelcome() {
  const dispatch = useAppDispatch();
  const { sendPrompt } = useChatStreamActions();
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
    <div className="relative flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-4 pb-3 pt-4 sm:justify-center sm:px-6 sm:pb-12">
      {/* Subtle luminous ambient backdrop */}
      <div
        aria-hidden="true"
        className="lm-glow-backdrop pointer-events-none absolute inset-0"
      />

      {/* Centered Gemini-inspired stack on desktop, thumb-reachable bottom composer on mobile */}
      <div className="relative z-10 mx-auto flex w-full max-w-165 flex-1 flex-col items-center justify-between sm:flex-initial sm:justify-center md:mt-16">
        {/* Heading + suggestions */}
        <div className="flex w-full flex-1 flex-col items-center justify-center sm:contents">
          <div className="animate-gemini-enter order-1 mb-6 text-center sm:mb-7">
            {activeGem ? (
              <div className="flex flex-col items-center gap-2.5">
                <span
                  className="flex size-10 items-center justify-center rounded-full text-gemini-on-brand shadow-xs"
                  style={{ backgroundColor: activeGem.accentColor }}
                >
                  <Sparkles className="size-5" />
                </span>
                <h1 className="text-[30px] font-normal leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[36px]">
                  {activeGem.name}
                </h1>
                <p className="max-w-md text-sm text-gemini-text-muted">
                  {activeGem.description}
                </p>
              </div>
            ) : isTemporaryMode ? (
              <div className="flex flex-col items-center gap-2">
                <MessageCircleDashed className="size-7 text-gemini-text-muted" />
                <h1 className="text-[30px] font-normal leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[36px]">
                  Temporary chat
                </h1>
                <p className="text-sm text-gemini-text-subtle">
                  This chat won&apos;t appear in your recent history.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <GeminiSparkleIcon className="size-8 sm:hidden" />
                <h1 className="text-[32px] font-normal leading-[1.22] tracking-[-0.015em] text-gemini-text sm:text-[36px]">
                  Where should we start?
                </h1>
              </div>
            )}
          </div>

          {/* Left-aligned vertical borderless suggestion rows (Gemini LR26 pattern) */}
          {!activeGem && visibleSuggestions.length > 0 ? (
            <div
              role="group"
              aria-label="Suggested prompts"
              className="animate-gemini-enter order-2 mt-6 flex w-full max-w-160 flex-col sm:order-4 sm:mt-6"
            >
              {visibleSuggestions.map((suggestion) => (
                <div
                  key={suggestion.id}
                  className="group flex h-12 w-full items-center justify-between gap-2 rounded-full pl-4 pr-2 transition-colors duration-200 hover:bg-gemini-surface-hover"
                >
                  <button
                    type="button"
                    onClick={() =>
                      void sendPrompt(
                        suggestion.text,
                        suggestion.toolId ?? null,
                      )
                    }
                    className="flex h-full min-w-0 flex-1 items-center gap-3 text-left text-[14px] font-normal text-gemini-text"
                  >
                    {renderSuggestionIcon(suggestion.icon)}
                    <span className="truncate">{suggestion.text}</span>
                  </button>
                  <TooltipIconButton
                    tooltip="Dismiss"
                    size="icon-xs"
                    onClick={() => dispatch(dismissSuggestion(suggestion.id))}
                    aria-label="Dismiss suggestion"
                    className="size-7 shrink-0 rounded-full text-gemini-text-subtle opacity-0 transition-opacity hover:bg-foreground/10 hover:text-gemini-text group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <X className="size-3.5" />
                  </TooltipIconButton>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Chat / Task Segmented Toggle: above composer on mobile, below composer on sm+ */}
        <div className="order-3 mb-3 shrink-0 sm:mb-0 sm:mt-3.5">
          <ChatSparkToggle />
        </div>

        {/* Single mounted PromptComposer: bottom-docked on mobile, centered below heading on sm+ */}
        <div className="pb-safe order-4 w-full shrink-0 sm:order-2 sm:pb-0">
          <PromptComposer menuPlacement="up" autoFocus />
        </div>
      </div>
    </div>
  );
}
