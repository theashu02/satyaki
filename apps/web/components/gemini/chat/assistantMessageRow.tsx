"use client";

import { memo, useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { shallowEqual } from "react-redux";
import { ChevronDown, Code2 } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { cn } from "@repo/ui/utils";
import type { McpToolCallEvent, PdfStageEventData } from "@satyaki/types";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { resolveLiveAssistantStatus } from "@/lib/gemini/liveStatus";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectMessageById } from "@/store/selectors";
import {
  editImagePromptThunk,
  openCodeInCanvasThunk,
} from "@/store/workspaceThunks";
import { openCanvasArtifact } from "@/store/workspaceUiSlice";
import type { GeminiWebSearchState } from "@/types/gemini";
import { useCompareStreamActions } from "../arena/compareStreamContext";
import { GeminiSparkleIcon } from "../geminiIcons";
import { AssistantMessageActions } from "./assistantMessageActions";
import { LiveStatusIndicator } from "./liveStatusIndicator";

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

const ImageGenerationCard = dynamic(
  () =>
    import("@/components/images/imageGenerationCard").then(
      (mod) => mod.ImageGenerationCard,
    ),
  {
    loading: () => <Skeleton className="h-72 w-full max-w-md rounded-3xl" />,
  },
);

const WebSearchCard = dynamic(
  () => import("./webSearchCard").then((mod) => mod.WebSearchCard),
  {
    loading: () => <Skeleton className="mb-3 h-14 w-full rounded-2xl" />,
  },
);

const McpToolCard = dynamic(
  () => import("./mcpToolCard").then((mod) => mod.McpToolCard),
  {
    loading: () => <Skeleton className="mb-3 h-14 w-full rounded-2xl" />,
  },
);

const PdfMessageCard = dynamic(
  () => import("../pdf/pdfMessageCard").then((mod) => mod.PdfMessageCard),
  {
    loading: () => <Skeleton className="mt-3 h-24 w-full max-w-md rounded-2xl" />,
  },
);

/**
 * Isolated leaf that subscribes to live streaming text so token deltas never
 * re-render the surrounding AssistantMessageRow chrome, badges, or actions.
 */
const AssistantMessageTextBody = memo(function AssistantMessageTextBody({
  messageId,
  isStreaming,
  isImageMessage,
  webSearch,
  mcpToolCalls,
  pdfJobs,
  onOpenCodeInCanvas,
}: {
  messageId: string;
  isStreaming: boolean;
  isImageMessage: boolean;
  webSearch?: GeminiWebSearchState | null;
  mcpToolCalls?: readonly McpToolCallEvent[];
  pdfJobs?: readonly PdfStageEventData[];
  onOpenCodeInCanvas: (code: string, language: string) => void;
}) {
  const content = useAppSelector(
    (state) => selectMessageById(state, messageId)?.content ?? "",
  );

  if (content) {
    return (
      <MarkdownContent
        content={content}
        onOpenCodeInCanvas={onOpenCodeInCanvas}
      />
    );
  }

  const liveStatus = resolveLiveAssistantStatus({
    isStreaming,
    hasContent: false,
    isImageMessage,
    webSearch,
    mcpToolCalls,
    pdfJobs,
  });

  if (liveStatus) {
    return <LiveStatusIndicator status={liveStatus} />;
  }

  return null;
});

const AssistantFooterActions = memo(function AssistantFooterActions({
  conversationId,
  messageId,
  feedback,
  isArena,
  onRedo,
  onOpenCanvas,
}: {
  conversationId: string | null;
  messageId: string;
  feedback?: "up" | "down" | null;
  isArena: boolean;
  onRedo: () => void;
  onOpenCanvas: (code: string, language: string) => void;
}) {
  const content = useAppSelector(
    (state) => selectMessageById(state, messageId)?.content ?? "",
  );

  return (
    <AssistantMessageActions
      conversationId={conversationId}
      messageId={messageId}
      content={content}
      feedback={feedback}
      isArena={isArena}
      onRedo={onRedo}
      onOpenCanvas={onOpenCanvas}
    />
  );
});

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
  // Subscribe only to structural message fields (not live `content` string) so streaming tokens stay isolated in AssistantMessageTextBody.
  const meta = useAppSelector((state) => {
    const msg = selectMessageById(state, messageId);
    if (!msg) return null;
    return {
      id: msg.id,
      hasContent: msg.content.length > 0,
      isStreaming: Boolean(msg.isStreaming),
      isArena: Boolean(msg.isArena),
      singleModelId: msg.singleModelId,
      thinkingSummary: msg.thinkingSummary,
      thinkingDurationSec: msg.thinkingDurationSec,
      generatedImage: msg.generatedImage,
      webSearch: msg.webSearch,
      mcpToolCalls: msg.mcpToolCalls,
      pdfJobs: msg.pdfJobs,
      arenaSnapshot: msg.arenaSnapshot,
      canvasArtifact: msg.canvasArtifact,
      feedback: msg.feedback,
    };
  }, shallowEqual);

  const liveWebSearch = useAppSelector((state) =>
    state.arenaStream.activeMessageId === messageId
      ? state.arenaStream.webSearch
      : null,
  );
  const liveMcpToolCalls = useAppSelector((state) =>
    state.arenaStream.activeMessageId === messageId
      ? state.arenaStream.mcpToolCalls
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

  const originalImagePrompt = meta?.generatedImage?.originalPrompt;
  const canvasArtifact = meta?.canvasArtifact;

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

  if (!meta) return null;

  const isImageMessage = Boolean(meta.generatedImage);
  const isImageComplete = meta.generatedImage?.stage === "complete";
  const webSearch = liveWebSearch ?? meta.webSearch;
  const mcpToolCalls =
    liveMcpToolCalls && liveMcpToolCalls.length > 0
      ? liveMcpToolCalls
      : meta.mcpToolCalls ?? [];
  const pdfJobs = meta.pdfJobs ?? [];
  const renderablePdfJobs = pdfJobs.filter((job) => job.stage !== "reading");
  const showFooterActions =
    !meta.isStreaming &&
    (meta.hasContent ||
      isImageComplete ||
      Boolean(webSearch) ||
      mcpToolCalls.length > 0 ||
      pdfJobs.length > 0);

  const isCanvasSelected =
    Boolean(meta.canvasArtifact) && activeCanvasId === meta.canvasArtifact?.id;

  return (
    <article
      className={cn(
        "animate-gemini-enter mx-auto flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3.5",
        meta.isArena ? "max-w-272" : "max-w-177",
      )}
    >
      <div className="flex shrink-0 items-center gap-2 sm:mt-0.5">
        <GeminiSparkleIcon
          className="size-5.5 sm:size-6"
          isStreaming={meta.isStreaming}
        />
        {!meta.isArena && meta.singleModelId ? (
          <Badge
            variant="secondary"
            className="h-6 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted sm:hidden"
          >
            {getArenaModelLabel(meta.singleModelId)}
          </Badge>
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        {!meta.isArena && meta.singleModelId ? (
          <div className="mb-2 hidden items-center gap-2 sm:flex">
            <Badge
              variant="secondary"
              className="h-6 gap-1.5 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted"
            >
              {getArenaModelLabel(meta.singleModelId)}
            </Badge>
          </div>
        ) : null}

        {meta.thinkingSummary ? (
          <div className="mb-3">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setThinkingExpanded((prev) => !prev)}
              className="h-auto px-0 py-1 text-xs font-medium text-gemini-text-muted hover:bg-transparent hover:text-gemini-text"
            >
              <span>
                {thinkingExpanded ? "Hide thinking" : "Show thinking"}
                {meta.thinkingDurationSec
                  ? ` · ${meta.thinkingDurationSec}s`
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
                {meta.thinkingSummary}
              </div>
            ) : null}
          </div>
        ) : null}

        {meta.generatedImage ? (
          <ImageGenerationCard
            item={meta.generatedImage}
            aspectRatio={meta.generatedImage.aspectRatio}
            onRetry={handleRedo}
            onEdit={handleEditImagePrompt}
          />
        ) : null}

        {webSearch &&
        (webSearch.sources.length > 0 ||
          (webSearch.status !== "preparing" &&
            webSearch.status !== "searching")) ? (
          <WebSearchCard webSearch={webSearch} />
        ) : null}

        {mcpToolCalls.length > 0 ? (
          <McpToolCard calls={mcpToolCalls} />
        ) : null}

        {meta.isArena ? (
          <ArenaTurnView
            messageId={meta.id}
            snapshot={meta.arenaSnapshot}
            onOpenCodeInCanvas={handleOpenCodeInCanvas}
          />
        ) : (
          <AssistantMessageTextBody
            messageId={meta.id}
            isStreaming={meta.isStreaming}
            isImageMessage={isImageMessage}
            webSearch={webSearch}
            mcpToolCalls={mcpToolCalls}
            pdfJobs={pdfJobs}
            onOpenCodeInCanvas={handleOpenCodeInCanvas}
          />
        )}

        {renderablePdfJobs.length > 0 && activeConversationId ? (
          <div className="mt-3 flex flex-col gap-2.5">
            {renderablePdfJobs.map((job) => (
              <PdfMessageCard
                key={job.jobId}
                conversationId={activeConversationId}
                messageId={meta.id}
                job={job}
              />
            ))}
          </div>
        ) : null}

        {meta.canvasArtifact ? (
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
                    {meta.canvasArtifact.title}
                  </p>
                  <p className="text-xs text-gemini-text-subtle">
                    Click to open in Canvas · {meta.canvasArtifact.language}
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
          <AssistantFooterActions
            conversationId={activeConversationId}
            messageId={meta.id}
            feedback={meta.feedback}
            isArena={meta.isArena}
            onRedo={handleRedo}
            onOpenCanvas={handleOpenCodeInCanvas}
          />
        ) : null}
      </div>
    </article>
  );
});
