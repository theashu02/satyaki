"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  BookOpen,
  Code2,
  Compass,
  Image as ImageIcon,
  MessageCircleDashed,
  Pencil,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import { HOME_SUGGESTION_CHIPS } from "@/lib/gemini/constants";
import type {
  GeminiAttachment,
  GeminiGem,
  GeminiModelId,
  GeminiSuggestionChip,
  GeminiToolId,
} from "@/types/gemini";
import { GeminiSparkleIcon } from "./gemini-icons";
import { PromptComposer } from "./prompt-composer";

interface HomeWelcomeProps {
  draft: string;
  onDraftChange: (value: string) => void;
  selectedModel: GeminiModelId;
  onSelectModel: (model: GeminiModelId) => void;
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

function renderChipIcon(
  icon: GeminiSuggestionChip["icon"],
  accentClass: string,
): ReactNode {
  const cls = cn("size-4 shrink-0", accentClass);
  switch (icon) {
    case "image":
      return <ImageIcon className={cls} />;
    case "pen":
      return <Pencil className={cls} />;
    case "code":
      return <Code2 className={cls} />;
    case "research":
      return <Compass className={cls} />;
    case "learn":
      return <BookOpen className={cls} />;
    case "video":
      return <Video className={cls} />;
  }
}

export function HomeWelcome({
  draft,
  onDraftChange,
  selectedModel,
  onSelectModel,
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
  const [expandedChipId, setExpandedChipId] = useState<string | null>(null);

  const expandedChip = expandedChipId
    ? HOME_SUGGESTION_CHIPS.find((chip) => chip.id === expandedChipId) ?? null
    : null;

  const handleChipClick = (chip: GeminiSuggestionChip) => {
    if (expandedChipId === chip.id) {
      setExpandedChipId(null);
      return;
    }
    setExpandedChipId(chip.id);
    if (chip.toolId) {
      onSelectTool(chip.toolId);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between px-4 pb-3 pt-4 sm:justify-center sm:px-6 sm:pb-12">
      {/* Greeting + Desktop Composer */}
      <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col justify-center sm:flex-initial">
        {/* Greeting Header */}
        <div className="animate-gemini-enter mb-6 px-1 sm:mb-7">
          {activeGem ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex size-8 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: activeGem.accentColor }}
                >
                  <Sparkles className="size-4" />
                </span>
                <span className="text-lg font-medium text-[var(--gemini-text)]">
                  {activeGem.name}
                </span>
              </div>
              <h1 className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-[var(--gemini-text)] sm:text-[36px]">
                {activeGem.description}
              </h1>
            </div>
          ) : isTemporaryMode ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 text-[var(--gemini-text-muted)]">
                <MessageCircleDashed className="size-6" />
                <span className="text-xl font-normal sm:text-[22px]">
                  Temporary chat
                </span>
              </div>
              <h1 className="text-[28px] font-normal leading-[1.18] tracking-[-0.02em] text-[var(--gemini-text)] sm:text-[38px]">
                What&apos;s on your mind?
              </h1>
              <p className="text-sm text-[var(--gemini-text-subtle)]">
                Temporary chats won&apos;t appear in your history or recent chats list.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <GeminiSparkleIcon className="size-7 sm:size-8" />
                <span className="text-[20px] font-normal text-[var(--gemini-text-muted)] sm:text-[23px]">
                  Hi there
                </span>
              </div>
              <h1 className="text-[30px] font-normal leading-[1.16] tracking-[-0.025em] text-[var(--gemini-text)] sm:text-[40px] md:text-[44px]">
                Where should we start?
              </h1>
            </div>
          )}
        </div>

        {/* Desktop & Tablet inline centered composer */}
        <div className="hidden sm:block">
          <PromptComposer
            value={draft}
            onChange={onDraftChange}
            selectedModel={selectedModel}
            onSelectModel={onSelectModel}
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
            autoFocus
          />
        </div>

        {/* Quick-action suggestion chips */}
        {!activeGem ? (
          <div className="mt-4 sm:mt-5">
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
              {HOME_SUGGESTION_CHIPS.map((chip) => {
                const isSelected = expandedChipId === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => handleChipClick(chip)}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-4 text-[13.5px] font-medium transition-colors",
                      isSelected
                        ? "border-[var(--gemini-accent)]/50 bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                        : "border-transparent bg-[var(--gemini-surface)] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]",
                    )}
                  >
                    {renderChipIcon(chip.icon, chip.accentClass)}
                    <span>{chip.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Contextual starter suggestions when a chip is tapped */}
            {expandedChip ? (
              <div className="animate-gemini-enter mt-3 rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/65 p-2">
                <div className="flex items-center justify-between px-3 py-1.5">
                  <span className="text-xs font-medium text-[var(--gemini-text-muted)]">
                    {expandedChip.label} ideas
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedChipId(null)}
                    aria-label="Dismiss suggestions"
                    className="rounded-full p-1 text-[var(--gemini-text-subtle)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <div className="space-y-1">
                  {expandedChip.starters.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => {
                        setExpandedChipId(null);
                        onSubmit(starter, expandedChip.toolId ?? null);
                      }}
                      className="group flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left text-[13.5px] text-[var(--gemini-text)] transition-colors hover:bg-[var(--gemini-surface-hover)]"
                    >
                      <span className="line-clamp-1">{starter}</span>
                      <ArrowRight className="size-4 shrink-0 text-[var(--gemini-text-subtle)] opacity-0 transition-opacity group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Mobile bottom-anchored composer + disclaimer */}
      <div className="mx-auto w-full max-w-[760px] pt-3 sm:hidden">
        <PromptComposer
          value={draft}
          onChange={onDraftChange}
          selectedModel={selectedModel}
          onSelectModel={onSelectModel}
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
        <p className="mt-2 text-center text-[11px] text-[var(--gemini-text-subtle)]">
          Gemini can make mistakes, so double-check it.
        </p>
      </div>
    </div>
  );
}
