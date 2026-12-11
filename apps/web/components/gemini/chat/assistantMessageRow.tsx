"use client";

import { memo, useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Code2 } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { cn } from "@repo/ui/utils";
import { ImageGenerationCard } from "@/components/images/imageGenerationCard";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectMessageById } from "@/store/selectors";
import {
  editImagePromptThunk,
  openCodeInCanvasThunk,
} from "@/store/workspaceThunks";
import { openCanvasArtifact } from "@/store/workspaceUiSlice";
import { useCompareStreamActions } from "../arena/compareStreamContext";
import { GeminiSparkleIcon } from "../geminiIcons";
import { AssistantMessageActions } from "./assistantMessageActions";
import { WebSearchCard } from "./webSearchCard";

const MarkdownContent = dynamic(
  () =>
    import("@/components/arena/MarkdownContent").then(
      (mod) => mod.MarkdownContent,
    ),
  {
    loading: () => (
      <div className="space-y-2 py-1">
        <Skeleton className="h-4 w-3/4 rounded" />
        <Skeleton className="h-4 w-1/2 rounded" />
      </div>
    ),
  },
);

const ArenaTurnView = dynamic(
  () => import("../arena/arenaTurnView").then((mod) => mod.ArenaTurnView),
  {
    loading: () => (
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
      </div>
    ),
  },
);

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
  const liveWebSearch = useAppSelector((state) =>
    state.arenaStream.activeMessageId === messageId
      ? state.arenaStream.webSearch
      : null,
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
  const webSearch = liveWebSearch ?? message.webSearch;
  const showFooterActions =
    !message.isStreaming &&
    (Boolean(message.content) || isImageComplete || Boolean(webSearch));

  const isCanvasSelected =
    Boolean(message.canvasArtifact) &&
    activeCanvasId === message.canvasArtifact?.id;

  return (
    <article
      className={cn(
        "animate-gemini-enter mx-auto flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-4",
        message.isArena ? "max-w-272" : "max-w-177",
      )}
    >
      <div className="flex shrink-0 items-center gap-2 sm:mt-0.5">
        <GeminiSparkleIcon
          className="size-6 sm:size-6.5"
          isStreaming={Boolean(message.isStreaming)}
        />
        {!message.isArena && message.singleModelId ? (
          <Badge
            variant="secondary"
            className="h-6 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted sm:hidden"
          >
            {getArenaModelLabel(message.singleModelId)}
          </Badge>
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        {!message.isArena && message.singleModelId ? (
          <div className="mb-2 hidden items-center gap-2 sm:flex">
            <Badge
              variant="secondary"
              className="h-6 gap-1.5 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted"
            >
              {getArenaModelLabel(message.singleModelId)}
            </Badge>
          </div>
        ) : null}

        {message.thinkingSummary ? (
          <div className="mb-3">
            <Button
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

        {message.generatedImage ? (
          <ImageGenerationCard
            item={message.generatedImage}
            aspectRatio={message.generatedImage.aspectRatio}
            onRetry={handleRedo}
            onEdit={handleEditImagePrompt}
          />
        ) : null}

        {webSearch ? <WebSearchCard webSearch={webSearch} /> : null}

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
            <span className="size-2 animate-pulse rounded-full bg-gemini-accent" />
            <span>
              {webSearch?.status === "preparing"
                ? "Preparing Parallel web search..."
                : webSearch?.status === "searching"
                  ? "Searching live web sources..."
                  : webSearch?.status === "done"
                    ? "Summarizing sources with AI..."
                    : "Thinking..."}
            </span>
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
            onRedo={handleRedo}
            onOpenCanvas={handleOpenCodeInCanvas}
          />
        ) : null}
      </div>
    </article>
  );
});
