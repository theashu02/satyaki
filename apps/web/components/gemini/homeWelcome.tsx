"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  LayoutGrid,
  MessageCircleDashed,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  ImageMeshBackdrop,
  type ImageMeshBackdropHandle,
} from "@/components/images/imageMeshBackdrop";
import { ImageZeroStateView } from "@/components/images/imageZeroStateView";
import type {
  ImageInspirationCard,
  ImageMeshPalette,
} from "@/components/images/imageTemplates";
import { ZERO_STATE_SUGGESTIONS } from "@/lib/gemini/constants";
import { setDraft } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectActiveGem, selectIsImageMode } from "@/store/selectors";
import { addAttachmentsThunk } from "@/store/workspaceThunks";
import { dismissSuggestion } from "@/store/workspaceUiSlice";
import type { ZeroStateSuggestion } from "@/types/gemini";
import { ArenaMatchupStrip } from "./arena/arenaMatchupStrip";
import { useCompareStreamActions } from "./arena/compareStreamContext";
import { ChatSparkToggle } from "./chatSparkToggle";
import { GeminiSparkleIcon } from "./geminiIcons";
import { PromptComposer } from "./promptComposer";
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

interface HomeWelcomeProps {
  imageMode?: boolean;
}

export function HomeWelcome({ imageMode }: HomeWelcomeProps) {
  const dispatch = useAppDispatch();
  const { sendPrompt } = useCompareStreamActions();
  const activeGem = useAppSelector(selectActiveGem);
  const storeIsImageMode = useAppSelector(selectIsImageMode);
  const isImageMode = imageMode ?? storeIsImageMode;
  const isTemporaryMode = useAppSelector(
    (state) => state.workspaceUi.isTemporaryMode,
  );
  const dismissedIds = useAppSelector(
    (state) => state.workspaceUi.dismissedSuggestionIds,
  );
  const attachments = useAppSelector((state) => state.composer.attachments);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );
  const [composerFocusTick, setComposerFocusTick] = useState(0);
  const meshBackdropRef = useRef<ImageMeshBackdropHandle>(null);

  const visibleSuggestions = ZERO_STATE_SUGGESTIONS.filter(
    (item) => !dismissedIds.includes(item.id),
  );

  const handleSelectImageTemplate = (card: ImageInspirationCard) => {
    setSelectedTemplateId(card.id);
    const hasPhoto = attachments.length > 0;
    dispatch(setDraft(hasPhoto ? card.restylePrompt : card.prompt));
    setComposerFocusTick((tick) => tick + 1);
  };

  const handleClearImageTemplate = useCallback(() => {
    setSelectedTemplateId(null);
  }, []);

  const handleCarouselScrollBlend = useCallback(
    (
      leftPalette: ImageMeshPalette,
      rightPalette: ImageMeshPalette,
      weight: number,
    ) => {
      meshBackdropRef.current?.setScrollBlend(
        leftPalette,
        rightPalette,
        weight,
      );
    },
    [],
  );

  if (isImageMode) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-gemini-bg">
        <ImageMeshBackdrop ref={meshBackdropRef} />

        <ImageZeroStateView
          selectedTemplateId={selectedTemplateId}
          hasUploadedAttachment={attachments.length > 0}
          onAttachFiles={(files) => dispatch(addAttachmentsThunk(files))}
          onSelectTemplate={handleSelectImageTemplate}
          onClearTemplateSelection={handleClearImageTemplate}
          onScrollBlend={handleCarouselScrollBlend}
        />

        <div
          className="relative z-10 shrink-0 px-3 pt-2 sm:px-6"
          style={{
            paddingBottom: "calc(20px + env(safe-area-inset-bottom, 0px))",
          }}
        >
          <div className="mx-auto max-w-165">
            <PromptComposer
              menuPlacement="up"
              autoFocus
              focusTrigger={composerFocusTick}
              imageMode
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-4 pb-3 pt-4 sm:justify-center sm:px-6 sm:pb-8">
      {/* Luminous ambient background glow (lm-glow) */}
      <div
        aria-hidden="true"
        className="lm-glow-backdrop pointer-events-none absolute inset-0"
      />

      {/* Centered Gemini-inspired hero stack on desktop, thumb-reachable composer on mobile */}
      <div className="relative z-10 mx-auto flex w-full max-w-165 flex-1 flex-col items-center justify-center sm:flex-initial">
        <div className="flex w-full flex-1 flex-col items-center justify-center pb-4 sm:contents sm:pb-0">
          {/* Heading */}
          <div className="animate-gemini-enter order-1 mb-5 text-center sm:mb-6">
            {activeGem ? (
              <div className="flex flex-col items-center gap-2.5">
                <span
                  className="flex size-10 items-center justify-center rounded-full text-gemini-on-brand shadow-xs"
                  style={{ backgroundColor: activeGem.accentColor }}
                >
                  <Sparkles className="size-5" />
                </span>
                <h1 className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[36px]">
                  {activeGem.name}
                </h1>
                <p className="max-w-md text-sm text-gemini-text-muted">
                  {activeGem.description}
                </p>
              </div>
            ) : isTemporaryMode ? (
              <div className="flex flex-col items-center gap-2">
                <MessageCircleDashed className="size-7 text-gemini-text-muted" />
                <h1 className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[36px]">
                  Temporary chat
                </h1>
                <p className="text-sm text-gemini-text-subtle">
                  This chat won&apos;t appear in your recent history.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <GeminiSparkleIcon className="size-7 sm:size-8" />
                <h1 className="text-[28px] font-normal leading-[1.18] tracking-[-0.025em] text-gemini-text sm:text-[36px] md:text-[40px]">
                  Where should we start?
                </h1>
              </div>
            )}
          </div>

          {/* Chat / Task Segmented Toggle */}
          <div className="order-2 mb-4 sm:order-3 sm:mb-0 sm:mt-3.5">
            <ChatSparkToggle />
          </div>

          {/* Dismissible Suggested Prompt Pills */}
          {!activeGem && visibleSuggestions.length > 0 ? (
            <div
              role="group"
              aria-label="Suggested prompts"
              className="animate-gemini-enter order-3 mt-1 flex w-full max-w-165 flex-wrap items-center justify-center gap-2 sm:order-4 sm:mt-5"
            >
              {visibleSuggestions.map((suggestion) => (
                <div
                  key={suggestion.id}
                  className="group flex max-w-full items-center gap-1 rounded-full border border-gemini-border/75 bg-gemini-surface-elevated/85 pl-3.5 pr-1.5 shadow-xs backdrop-blur-sm transition-all duration-150 hover:border-gemini-outline/50 hover:bg-gemini-surface-hover"
                >
                  <button
                    type="button"
                    onClick={() =>
                      void sendPrompt(
                        suggestion.text,
                        suggestion.toolId ?? null,
                      )
                    }
                    className="flex min-w-0 items-center gap-2 py-2 text-left text-[13px] font-medium text-gemini-text"
                  >
                    {renderSuggestionIcon(suggestion.icon)}
                    <span className="truncate">{suggestion.text}</span>
                  </button>
                  <TooltipIconButton
                    tooltip="Dismiss"
                    size="icon-xs"
                    onClick={() => dispatch(dismissSuggestion(suggestion.id))}
                    aria-label="Dismiss suggestion"
                    className="size-6 shrink-0 rounded-full text-gemini-text-subtle opacity-65 transition-opacity hover:bg-foreground/10 hover:text-gemini-text group-hover:opacity-100"
                  >
                    <X className="size-3.5" />
                  </TooltipIconButton>
                </div>
              ))}
            </div>
          ) : null}

          <ArenaMatchupStrip />
        </div>

        {/* Single mounted PromptComposer: bottom-docked on mobile, centered below heading on sm+ */}
        <div className="pb-safe order-4 w-full shrink-0 pt-2 sm:order-2 sm:pb-0 sm:pt-0">
          <PromptComposer menuPlacement="up" autoFocus />
        </div>
      </div>
    </div>
  );
}
