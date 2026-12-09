"use client";

import { memo, useCallback, useState } from "react";
import { ChevronDown, Code2 } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectMessageById } from "@/store/selectors";
import {
  editImagePromptThunk,
  openCodeInCanvasThunk,
} from "@/store/workspaceThunks";
import { openCanvasArtifact } from "@/store/workspaceUiSlice";
import { MarkdownContent } from "@/components/arena/MarkdownContent";
import { ImageGenerationCard } from "@/components/images/imageGenerationCard";
import { ArenaTurnView } from "../arena/arenaTurnView";
import { useCompareStreamActions } from "../arena/compareStreamContext";
import { GeminiSparkleIcon } from "../geminiIcons";
import { AssistantMessageActions } from "./assistantMessageActions";
import { GeneratedVisualCard } from "./generatedVisualCard";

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

  const handleOpenCodeInCanvas = useCallback(
    (code: string, language: string) => {
      dispatch(openCodeInCanvasThunk(code, language));
    },
    [dispatch],
  );

  const originalImagePrompt = message?.generatedImage?.originalPrompt;
  const canvasArtifact = message?.canvasArtifact;

  const handleRedo = useCallback(() => {
    void regenerateAssistantMessage(messageId);
  }, [messageId, regenerateAssistantMessage]);

  const handleEditImagePrompt = useCallback(() => {
    if (originalImagePrompt) {
      dispatch(editImagePromptThunk(originalImagePrompt));
    }
  }, [dispatch, originalImagePrompt]);

  const handleOpenCanvasArtifact = useCallback(() => {
    if (canvasArtifact) {
      dispatch(openCanvasArtifact(canvasArtifact));
    }
  }, [canvasArtifact, dispatch]);

  if (!message) return null;

  const isImageMessage = Boolean(message.generatedImage);
  const isImageComplete = message.generatedImage?.stage === "complete";
  const showFooterActions =
    !message.isStreaming && (Boolean(message.content) || isImageComplete);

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
      {!isImageMessage ? (
        <div className="mt-1 shrink-0">
          <GeminiSparkleIcon
            className="size-6 sm:size-6.5"
            isStreaming={Boolean(message.isStreaming)}
          />
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        {!message.isArena && message.singleModelId && !isImageMessage ? (
          <div className="mb-2 flex items-center gap-2">
            <Badge
              variant="outline"
              className="h-6 gap-1.5 border-gemini-border/70 bg-gemini-surface px-2.5 text-xs font-medium text-gemini-text-muted"
            >
              <span className="size-1.5 rounded-full bg-gemini-accent" />
              <span>{getArenaModelLabel(message.singleModelId)}</span>
            </Badge>
          </div>
        ) : null}

        {message.thinkingSummary ? (
          <div className="mb-3">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setThinkingExpanded((prev) => !prev)}
              className="h-auto px-0 py-1 text-xs font-medium text-gemini-text-muted hover:bg-transparent hover:text-gemini-text"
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
            </Button>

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

        {message.generatedImage ? (
          <ImageGenerationCard
            item={message.generatedImage}
            onRetry={handleRedo}
            onEdit={handleEditImagePrompt}
          />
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
        ) : message.isStreaming && !isImageMessage ? (
          <div className="flex items-center gap-2 py-1.5 text-sm text-gemini-text-muted">
            <span>Thinking...</span>
          </div>
        ) : null}

        {message.canvasArtifact ? (
          <div className="mt-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleOpenCanvasArtifact}
              className={cn(
                "h-auto w-full max-w-sm justify-between gap-3 rounded-2xl p-3.5 text-left font-normal",
                isCanvasSelected
                  ? "border-gemini-accent bg-gemini-surface-active/40 hover:bg-gemini-surface-active/50"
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
            </Button>
          </div>
        ) : null}

        {showFooterActions ? (
          <AssistantMessageActions
            conversationId={activeConversationId}
            messageId={message.id}
            content={message.content}
            feedback={message.feedback}
            isArena={Boolean(message.isArena)}
            isImageMessage={isImageMessage}
            onRedo={handleRedo}
            onOpenCanvas={handleOpenCodeInCanvas}
          />
        ) : null}
      </div>
    </article>
  );
});
