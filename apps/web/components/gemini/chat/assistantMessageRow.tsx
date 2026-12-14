"use client";

import { memo, useCallback } from "react";
import dynamic from "next/dynamic";
import { shallowEqual } from "react-redux";
import { Badge } from "@repo/ui/badge";
import { Skeleton } from "@repo/ui/skeleton";
import type {
  DocumentArtifactRefEvent,
  DocumentToolStatusEvent,
  McpToolCallEvent,
} from "@satyaki/types";
import { getChatModelLabel } from "@/common/config/models";
import type { GeminiWebSearchState } from "@/common/types";
import { resolveLiveAssistantStatus } from "@/lib/gemini/liveStatus";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectMessageById } from "@/store/selectors";
import { openCanvasArtifact } from "@/store/slices/workspaceUiSlice";
import {
  editImagePromptThunk,
  openCodeInCanvasThunk,
} from "@/store/thunks";
import { GeminiSparkleIcon } from "../geminiIcons";
import { DocumentStatusIndicator } from "../pdf/documentStatusIndicator";
import { AssistantCanvasCard } from "./assistantCanvasCard";
import { AssistantMessageActions } from "./assistantMessageActions";
import { AssistantThinkingSection } from "./assistantThinkingSection";
import { useChatStreamActions } from "./chatStreamContext";
import { LiveStatusIndicator } from "./liveStatusIndicator";

const MarkdownContent = dynamic(
  () => import("./markdownContent").then((mod) => mod.MarkdownContent),
  {
    loading: () => (
      <div className="space-y-2 py-1">
        <Skeleton className="h-4 w-3/4 rounded" />
        <Skeleton className="h-4 w-1/2 rounded" />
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

const DocumentArtifactMessageCard = dynamic(
  () =>
    import("../pdf/documentArtifactMessageCard").then(
      (mod) => mod.DocumentArtifactMessageCard,
    ),
  {
    loading: () => (
      <Skeleton className="mt-3 h-16 w-full max-w-md rounded-md" />
    ),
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
  hasActiveDocStatus,
  webSearch,
  mcpToolCalls,
  onOpenCodeInCanvas,
}: {
  messageId: string;
  isStreaming: boolean;
  isImageMessage: boolean;
  hasActiveDocStatus: boolean;
  webSearch?: GeminiWebSearchState | null;
  mcpToolCalls?: readonly McpToolCallEvent[];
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

  if (hasActiveDocStatus) {
    return null;
  }

  const liveStatus = resolveLiveAssistantStatus({
    isStreaming,
    hasContent: false,
    isImageMessage,
    webSearch,
    mcpToolCalls,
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
  onRedo,
  onOpenCanvas,
}: {
  conversationId: string | null;
  messageId: string;
  feedback?: "up" | "down" | null;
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
  const { regenerateAssistantMessage } = useChatStreamActions();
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
      singleModelId: msg.singleModelId,
      thinkingSummary: msg.thinkingSummary,
      thinkingDurationSec: msg.thinkingDurationSec,
      generatedImage: msg.generatedImage,
      webSearch: msg.webSearch,
      mcpToolCalls: msg.mcpToolCalls,
      documentStatus: msg.documentStatus,
      documentArtifacts: msg.documentArtifacts,
      canvasArtifact: msg.canvasArtifact,
      feedback: msg.feedback,
    };
  }, shallowEqual);

  const liveWebSearch = useAppSelector((state) =>
    state.chatStream.activeMessageId === messageId
      ? state.chatStream.webSearch
      : null,
  );
  const liveMcpToolCalls = useAppSelector((state) =>
    state.chatStream.activeMessageId === messageId
      ? state.chatStream.mcpToolCalls
      : null,
  );
  const liveDocumentStatus = useAppSelector((state) =>
    state.chatStream.activeMessageId === messageId
      ? state.chatStream.documentStatus
      : null,
  );
  const activeCanvasId = useAppSelector((state) =>
    state.workspaceUi.isCanvasOpen
      ? (state.workspaceUi.activeCanvas?.id ?? null)
      : null,
  );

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
  const documentArtifacts: readonly DocumentArtifactRefEvent[] =
    meta.documentArtifacts ?? [];
  const activeDocStatus: DocumentToolStatusEvent | null =
    liveDocumentStatus ?? meta.documentStatus ?? null;
  const showDocStatusBanner = Boolean(
    activeDocStatus &&
      ((meta.isStreaming && activeDocStatus.status !== "ready") ||
        activeDocStatus.status === "failed"),
  );
  const showFooterActions =
    !meta.isStreaming &&
    (meta.hasContent ||
      isImageComplete ||
      Boolean(webSearch) ||
      mcpToolCalls.length > 0 ||
      documentArtifacts.length > 0);

  const isCanvasSelected =
    Boolean(meta.canvasArtifact) && activeCanvasId === meta.canvasArtifact?.id;

  return (
    <article className="animate-gemini-enter mx-auto flex w-full max-w-177 min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3.5">
      <div className="flex shrink-0 items-center gap-2 sm:mt-0.5">
        <GeminiSparkleIcon
          className="size-5.5 sm:size-6"
          isStreaming={meta.isStreaming}
        />
        {meta.singleModelId ? (
          <Badge
            variant="secondary"
            className="h-6 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted sm:hidden"
          >
            {getChatModelLabel(meta.singleModelId)}
          </Badge>
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        {meta.singleModelId ? (
          <div className="mb-2 hidden items-center gap-2 sm:flex">
            <Badge
              variant="secondary"
              className="h-6 gap-1.5 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted"
            >
              {getChatModelLabel(meta.singleModelId)}
            </Badge>
          </div>
        ) : null}

        {meta.thinkingSummary ? (
          <AssistantThinkingSection
            summary={meta.thinkingSummary}
            durationSec={meta.thinkingDurationSec}
          />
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

        {showDocStatusBanner && activeDocStatus ? (
          <DocumentStatusIndicator event={activeDocStatus} />
        ) : null}

        <AssistantMessageTextBody
          messageId={meta.id}
          isStreaming={meta.isStreaming}
          isImageMessage={isImageMessage}
          hasActiveDocStatus={showDocStatusBanner}
          webSearch={webSearch}
          mcpToolCalls={mcpToolCalls}
          onOpenCodeInCanvas={handleOpenCodeInCanvas}
        />

        {documentArtifacts.length > 0 && activeConversationId ? (
          <div className="mt-3 flex flex-col gap-2">
            {documentArtifacts.map((artifact) => (
              <DocumentArtifactMessageCard
                key={`${artifact.documentId}:v${artifact.version}`}
                conversationId={activeConversationId}
                artifact={artifact}
              />
            ))}
          </div>
        ) : null}

        {meta.canvasArtifact ? (
          <AssistantCanvasCard
            artifact={meta.canvasArtifact}
            isSelected={isCanvasSelected}
            onOpen={handleOpenCanvasArtifact}
          />
        ) : null}

        {showFooterActions ? (
          <AssistantFooterActions
            conversationId={activeConversationId}
            messageId={meta.id}
            feedback={meta.feedback}
            onRedo={handleRedo}
            onOpenCanvas={handleOpenCodeInCanvas}
          />
        ) : null}
      </div>
    </article>
  );
});
