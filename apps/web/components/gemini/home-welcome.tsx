"use client";

import { useState, type ReactNode } from "react";
import {
  BookOpen,
  LayoutGrid,
  MessageCircleDashed,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { ZERO_STATE_SUGGESTIONS } from "@/lib/gemini/constants";
import type {
  GeminiAttachment,
  GeminiComposerMode,
  GeminiGem,
  GeminiModelId,
  GeminiToolId,
  ZeroStateSuggestion,
} from "@/types/gemini";
import { ChatSparkToggle } from "./chat-spark-toggle";
import { GeminiSparkleIcon } from "./gemini-icons";
import { PromptComposer } from "./prompt-composer";

interface HomeWelcomeProps {
  draft: string;
  onDraftChange: (value: string) => void;
  selectedModel: GeminiModelId;
  onSelectModel: (model: GeminiModelId) => void;
  composerMode: GeminiComposerMode;
  onChangeComposerMode: (mode: GeminiComposerMode) => void;
  activeTool: GeminiToolId | null;
  onSelectTool: (tool: GeminiToolId | null) => void;
  activeGem: GeminiGem | null;
  onClearGem: () => void;
  attachments: GeminiAttachment[];
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  isTemporaryMode: boolean;
  isStreaming: boolean;
  onSubmit: (overridePrompt?: string, overrideTool?: GeminiToolId | null) => void;
  onStop: () => void;
}

function renderSuggestionIcon(icon: ZeroStateSuggestion["icon"]): ReactNode {
  const cls = "size-[18px] shrink-0 text-[var(--gemini-text-muted)]";
  switch (icon) {
    case "dynamic":
      return <LayoutGrid className={cls} />;
    case "person":
      return <User className={cls} />;
    case "journal":
      return <BookOpen className={cls} />;
  }
}

export function HomeWelcome({
  draft,
  onDraftChange,
  selectedModel,
  onSelectModel,
  composerMode,
  onChangeComposerMode,
  activeTool,
  onSelectTool,
  activeGem,
  onClearGem,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  isTemporaryMode,
  isStreaming,
  onSubmit,
  onStop,
}: HomeWelcomeProps) {
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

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

      {/* Centered Hero Stack */}
      <div className="relative z-10 mx-auto flex w-full max-w-[740px] flex-1 flex-col items-center justify-center sm:flex-initial">
        {/* Centered Heading */}
        <div className="animate-gemini-enter mb-7 text-center sm:mb-8">
          {activeGem ? (
            <div className="flex flex-col items-center gap-3">
              <span
                className="flex size-10 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: activeGem.accentColor }}
              >
                <Sparkles className="size-5" />
              </span>
              <h1 className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-[var(--gemini-text)] sm:text-[36px]">
                {activeGem.name}
              </h1>
              <p className="max-w-md text-sm text-[var(--gemini-text-muted)]">
                {activeGem.description}
              </p>
            </div>
          ) : isTemporaryMode ? (
            <div className="flex flex-col items-center gap-2">
              <MessageCircleDashed className="size-7 text-[var(--gemini-text-muted)]" />
              <h1 className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-[var(--gemini-text)] sm:text-[38px]">
                Temporary chat
              </h1>
              <p className="text-sm text-[var(--gemini-text-subtle)]">
                This chat won&apos;t appear in your recent history.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <GeminiSparkleIcon className="size-8 sm:hidden" />
              <h1 className="text-[30px] font-normal leading-[1.2] tracking-[-0.025em] text-[var(--gemini-text)] sm:text-[38px] md:text-[42px]">
                Where should we start?
              </h1>
            </div>
          )}
        </div>

        {/* Desktop & Tablet Centered Pill Composer + Chat/Task Segmented Toggle */}
        <div className="hidden w-full flex-col items-center sm:flex">
          <PromptComposer
            value={draft}
            onChange={onDraftChange}
            selectedModel={selectedModel}
            onSelectModel={onSelectModel}
            composerMode={composerMode}
            activeTool={activeTool}
            onSelectTool={onSelectTool}
            activeGem={activeGem}
            onClearGem={onClearGem}
            attachments={attachments}
            onAddAttachments={onAddAttachments}
            onRemoveAttachment={onRemoveAttachment}
            isStreaming={isStreaming}
            onSubmit={() => onSubmit()}
            onStop={onStop}
            menuPlacement="down"
            autoFocus
          />

          <div className="mt-4">
            <ChatSparkToggle
              mode={composerMode}
              onChange={onChangeComposerMode}
            />
          </div>
        </div>

        {/* Mobile Chat / Task Toggle */}
        <div className="mb-5 sm:hidden">
          <ChatSparkToggle
            mode={composerMode}
            onChange={onChangeComposerMode}
          />
        </div>

        {/* Dismissible Suggested Prompts (<suggestion-block>) */}
        {!activeGem && visibleSuggestions.length > 0 ? (
          <div
            role="group"
            aria-label="Suggested prompts"
            className="animate-gemini-enter mt-2 w-full max-w-[540px] space-y-2 sm:mt-7"
          >
            {visibleSuggestions.map((suggestion) => (
              <div
                key={suggestion.id}
                className="group flex items-center justify-between gap-2 rounded-full border border-[var(--gemini-border)]/70 bg-[var(--gemini-surface)]/85 pl-4 pr-2 transition-colors hover:bg-[var(--gemini-surface-hover)]"
              >
                <button
                  type="button"
                  onClick={() =>
                    onSubmit(suggestion.text, suggestion.toolId ?? null)
                  }
                  className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left text-[14px] text-[var(--gemini-text)]"
                >
                  {renderSuggestionIcon(suggestion.icon)}
                  <span className="truncate">{suggestion.text}</span>
                </button>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() =>
                          setDismissedIds((prev) => [...prev, suggestion.id])
                        }
                        aria-label="Dismiss suggestion"
                        className="size-7 shrink-0 rounded-full text-[var(--gemini-text-subtle)] opacity-75 transition-opacity hover:bg-black/10 hover:text-[var(--gemini-text)] group-hover:opacity-100 dark:hover:bg-white/10"
                      >
                        <X className="size-4" />
                      </Button>
                    }
                  />
                  <TooltipContent>Dismiss</TooltipContent>
                </Tooltip>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Mobile bottom-anchored pill composer */}
      <div className="relative z-10 mx-auto w-full max-w-[740px] pt-3 sm:hidden">
        <PromptComposer
          value={draft}
          onChange={onDraftChange}
          selectedModel={selectedModel}
          onSelectModel={onSelectModel}
          composerMode={composerMode}
          activeTool={activeTool}
          onSelectTool={onSelectTool}
          activeGem={activeGem}
          onClearGem={onClearGem}
          attachments={attachments}
          onAddAttachments={onAddAttachments}
          onRemoveAttachment={onRemoveAttachment}
          isStreaming={isStreaming}
          onSubmit={() => onSubmit()}
          onStop={onStop}
          menuPlacement="up"
        />
      </div>
    </div>
  );
}
