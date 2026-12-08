"use client";

import { memo, useCallback, useState } from "react";
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  MoreVertical,
  PanelRightOpen,
  RotateCw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import { useClipboardCopy } from "@/hooks/useClipboardCopy";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { getArenaModelLabel } from "@/lib/arena/constants";
import type { ResponseRewriteStyle } from "@/lib/gemini/response-engine";
import {
  rewriteAssistantMessageContent,
  toggleMessageFeedback,
} from "@/store/conversationsSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectMessageById } from "@/store/selectors";
import { openCodeInCanvasThunk } from "@/store/workspaceThunks";
import { openCanvasArtifact } from "@/store/workspaceUiSlice";
import { ArenaTurnView } from "../arena/arenaTurnView";
import { useCompareStreamActions } from "../arena/compareStreamContext";
import { GeminiSparkleIcon } from "../geminiIcons";
import { MarkdownContent } from "@/components/arena/MarkdownContent";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import { GeneratedVisualCard } from "./generatedVisualCard";

const REWRITE_OPTIONS: Array<{ style: ResponseRewriteStyle; label: string }> = [
  { style: "shorter", label: "Shorter" },
  { style: "longer", label: "Longer" },
  { style: "simpler", label: "Simpler" },
  { style: "professional", label: "More professional" },
];

export const AssistantMessageRow = memo(function AssistantMessageRow({
  messageId,
}: {
  messageId: string;
}) {
  const dispatch = useAppDispatch();
  const { regenerateAssistantMessage } = useCompareStreamActions();
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const message = useAppSelector((state) =>
    selectMessageById(state, messageId),
  );
  const activeCanvasId = useAppSelector((state) =>
    state.workspaceUi.isCanvasOpen
      ? (state.workspaceUi.activeCanvas?.id ?? null)
      : null,
  );

  const [thinkingExpanded, setThinkingExpanded] = useState(false);
  const { copied, copyText } = useClipboardCopy(1800);
  const { isSpeaking, toggleSpeak } = useSpeechSynthesis();

  const handleOpenCodeInCanvas = useCallback(
    (code: string, language: string) => {
      dispatch(openCodeInCanvasThunk(code, language));
    },
    [dispatch],
  );

  if (!message) return null;

  const isCanvasSelected =
    Boolean(message.canvasArtifact) &&
    activeCanvasId === message.canvasArtifact?.id;

  return (
    <article
      className={cn(
        "animate-gemini-enter mx-auto flex w-full min-w-0 items-start gap-3.5 sm:gap-4",
        message.isArena ? "max-w-272" : "max-w-190",
      )}
    >
      <div className="mt-1 shrink-0">
        <GeminiSparkleIcon
          className="size-6 sm:size-6.5"
          isStreaming={Boolean(message.isStreaming)}
        />
      </div>

      <div className="min-w-0 flex-1">
        {!message.isArena && message.singleModelId ? (
          <div className="mb-2 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gemini-border/70 bg-gemini-surface px-2.5 py-0.5 text-xs font-medium text-gemini-text-muted">
              <span className="size-1.5 rounded-full bg-gemini-accent" />
              <span>{getArenaModelLabel(message.singleModelId)}</span>
            </span>
          </div>
        ) : null}
        {message.thinkingSummary ? (
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setThinkingExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full py-1 text-xs font-medium text-gemini-text-muted transition-colors hover:text-gemini-text"
            >
              <span>
                {thinkingExpanded ? "Hide thinking" : "Show thinking"}
                {message.thinkingDurationSec
                  ? ` · ${message.thinkingDurationSec}s`
                  : ""}
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform",
                  thinkingExpanded && "rotate-180",
                )}
              />
            </button>

            {thinkingExpanded ? (
              <div className="mt-1.5 rounded-2xl border border-gemini-border bg-gemini-surface/70 px-4 py-3 text-[13px] leading-relaxed text-gemini-text-muted">
                {message.thinkingSummary}
              </div>
            ) : null}
          </div>
        ) : null}

        {message.generatedVisual ? (
          <GeneratedVisualCard visual={message.generatedVisual} />
        ) : null}

        {message.isArena ? (
          <ArenaTurnView
            messageId={message.id}
            snapshot={message.arenaSnapshot}
            onOpenCodeInCanvas={handleOpenCodeInCanvas}
          />
        ) : message.content ? (
          <MarkdownContent
            content={message.content}
            onOpenCodeInCanvas={handleOpenCodeInCanvas}
          />
        ) : message.isStreaming ? (
          <div className="flex items-center gap-2 py-1.5 text-sm text-gemini-text-muted">
            <span>Thinking...</span>
          </div>
        ) : null}

        {message.canvasArtifact ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={() =>
                dispatch(openCanvasArtifact(message.canvasArtifact!))
              }
              className={cn(
                "flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                isCanvasSelected
                  ? "border-gemini-accent bg-gemini-surface-active/40"
                  : "border-gemini-border bg-gemini-surface hover:bg-gemini-surface-hover",
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gemini-surface-elevated text-gemini-accent">
                  <Code2 className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gemini-text">
                    {message.canvasArtifact.title}
                  </p>
                  <p className="text-xs text-gemini-text-subtle">
                    Click to open in Canvas · {message.canvasArtifact.language}
                  </p>
                </div>
              </div>
              <Badge
                variant="secondary"
                className="shrink-0 bg-gemini-surface-elevated px-3 py-1 text-xs font-medium text-gemini-text"
              >
                Open
              </Badge>
            </button>
          </div>
        ) : null}

        {!message.isStreaming && message.content ? (
          <div className="mt-2.5 flex items-center gap-0.5 text-gemini-text-muted">
            <TooltipIconButton
              tooltip="Good response"
              size="icon-sm"
              onClick={() => {
                if (activeConversationId) {
                  dispatch(
                    toggleMessageFeedback({
                      conversationId: activeConversationId,
                      messageId: message.id,
                      feedback: "up",
                    }),
                  );
                }
              }}
              aria-label="Good response"
              className={cn(
                "rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text",
                message.feedback === "up" && "text-gemini-accent",
              )}
            >
              <ThumbsUp className="size-4" />
            </TooltipIconButton>

            <TooltipIconButton
              tooltip="Bad response"
              size="icon-sm"
              onClick={() => {
                if (activeConversationId) {
                  dispatch(
                    toggleMessageFeedback({
                      conversationId: activeConversationId,
                      messageId: message.id,
                      feedback: "down",
                    }),
                  );
                }
              }}
              aria-label="Bad response"
              className={cn(
                "rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text",
                message.feedback === "down" && "text-destructive",
              )}
            >
              <ThumbsDown className="size-4" />
            </TooltipIconButton>

            <TooltipIconButton
              tooltip="Redo"
              size="icon-sm"
              onClick={() => void regenerateAssistantMessage(message.id)}
              aria-label="Redo response"
              className="rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              <RotateCw className="size-4" />
            </TooltipIconButton>

            {!message.isArena ? (
              <TooltipIconButton
                tooltip="Open response in Canvas"
                size="icon-sm"
                onClick={() =>
                  handleOpenCodeInCanvas(message.content, "markdown")
                }
                aria-label="Open response in Canvas"
                className="rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text"
              >
                <PanelRightOpen className="size-4" />
              </TooltipIconButton>
            ) : null}

            <TooltipIconButton
              tooltip={copied ? "Copied" : "Copy"}
              size="icon-sm"
              onClick={() => void copyText(message.content)}
              aria-label="Copy response"
              className="rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              {copied ? (
                <Check className="size-4 text-gemini-success" />
              ) : (
                <Copy className="size-4" />
              )}
            </TooltipIconButton>

            <TooltipIconButton
              tooltip={isSpeaking ? "Stop" : "Listen"}
              size="icon-sm"
              onClick={() => toggleSpeak(message.content)}
              aria-label={isSpeaking ? "Stop listening" : "Listen"}
              className={cn(
                "rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text",
                isSpeaking && "text-gemini-accent",
              )}
            >
              {isSpeaking ? (
                <VolumeX className="size-4" />
              ) : (
                <Volume2 className="size-4" />
              )}
            </TooltipIconButton>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="More response actions"
                    className="rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text"
                  >
                    <MoreVertical className="size-4" />
                  </Button>
                }
              />
              <DropdownMenuContent
                side="top"
                align="start"
                className="w-48 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
                    Modify response
                  </DropdownMenuLabel>
                  {REWRITE_OPTIONS.map(({ style, label }) => (
                    <DropdownMenuItem
                      key={style}
                      onClick={() => {
                        if (activeConversationId) {
                          dispatch(
                            rewriteAssistantMessageContent({
                              conversationId: activeConversationId,
                              messageId: message.id,
                              style,
                            }),
                          );
                        }
                      }}
                      className="rounded-xl px-3 py-2 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
                    >
                      {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>
    </article>
  );
});
