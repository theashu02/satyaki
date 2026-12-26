"use client";

import { memo, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { isTextUIPart } from "ai";
import { shallowEqual } from "react-redux";
import { Badge } from "@repo/ui/badge";
import { Skeleton } from "@repo/ui/skeleton";
import type {
  DocumentArtifactRefEvent,
  McpToolCallEvent,
} from "@satyaki/types";
import { getChatModelLabel } from "@/common";
import {
  deriveImageFromToolPart,
  deriveMessageViewFromParts,
  getMessageParts,
  isImageToolPart,
} from "@/hooks/chat/uiMessageParts";
import { resolveLiveAssistantStatus } from "@/lib/gemini/liveStatus";
import { isDisplayableWebSearchState } from "@/lib/gemini/webSearchPresentation";
import {
  editImagePromptThunk,
  openCanvasArtifact,
  openCodeInCanvasThunk,
  selectMessageById,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { GeminiSparkleIcon } from "../geminiIcons";
import { AssistantCanvasCard } from "./assistantCanvasCard";
import { AssistantMessageActions } from "./assistantMessageActions";
import { AssistantThinkingSection } from "./assistantThinkingSection";
import {
  useChatStreamActions,
  useChatStreamMessages,
  useChatStreamStatus,
} from "./chatStreamContext";
import { LiveStatusIndicator } from "./liveStatusIndicator";
import { WebSearchSourcesTriggerChip } from "./webSearchSourcesPanel";

const EMPTY_MCP_TOOL_CALLS: readonly McpToolCallEvent[] = [];
const EMPTY_DOCUMENT_ARTIFACTS: readonly DocumentArtifactRefEvent[] = [];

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

export const AssistantMessageRow = memo(function AssistantMessageRow({
  messageId,
}: {
  messageId: string;
}) {
  const dispatch = useAppDispatch();
  const { regenerateAssistantMessage } = useChatStreamActions();
  const { status: chatStatus, error: chatError } = useChatStreamStatus();
  const { messagesById, latestMessageId } = useChatStreamMessages();
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );

  const persisted = useAppSelector((state) => {
    const msg = selectMessageById(state, messageId);
    if (!msg) return null;
    return {
      id: msg.id,
      content: msg.content,
      parts: msg.parts,
      toolId: msg.toolId,
      isStreaming: Boolean(msg.isStreaming),
      singleModelId: msg.singleModelId,
      thinkingSummary: msg.thinkingSummary,
      thinkingDurationSec: msg.thinkingDurationSec,
      generatedImage: msg.generatedImage,
      webSearch: msg.webSearch,
      mcpToolCalls: msg.mcpToolCalls,
      documentArtifacts: msg.documentArtifacts,
      canvasArtifact: msg.canvasArtifact,
      feedback: msg.feedback,
    };
  }, shallowEqual);

  const liveMessage = messagesById.get(messageId);
  const isLatestLiveMessage = latestMessageId === messageId;
  const isStreaming =
    (isLatestLiveMessage &&
      (chatStatus === "submitted" || chatStatus === "streaming")) ||
    Boolean(persisted?.isStreaming);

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

  const parts = useMemo(
    () => getMessageParts(liveMessage ?? persisted),
    [liveMessage, persisted],
  );

  const derived = useMemo(
    () =>
      deriveMessageViewFromParts(parts, {
        id: messageId,
        existingImage: persisted?.generatedImage,
        existingWebSearch: persisted?.webSearch,
        existingMcpCalls: persisted?.mcpToolCalls,
      }),
    [
      messageId,
      parts,
      persisted?.generatedImage,
      persisted?.mcpToolCalls,
      persisted?.webSearch,
    ],
  );

  const originalImagePrompt =
    derived.generatedImage?.originalPrompt ??
    persisted?.generatedImage?.originalPrompt;
  const canvasArtifact = persisted?.canvasArtifact;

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

  if (!persisted && !liveMessage) return null;

  const isImageTurn =
    persisted?.toolId === "create-images" || Boolean(derived.generatedImage);
  const hasImageToolPart = parts.some(isImageToolPart);
  const hasTextPart = parts.some(
    (part) => isTextUIPart(part) && part.text.length > 0,
  );
  const webSearch = derived.webSearch;
  const mcpToolCalls =
    derived.mcpToolCalls.length > 0
      ? derived.mcpToolCalls
      : (persisted?.mcpToolCalls ?? EMPTY_MCP_TOOL_CALLS);
  const documentArtifacts =
    persisted?.documentArtifacts ?? EMPTY_DOCUMENT_ARTIFACTS;
  const isImageComplete = derived.generatedImage?.stage === "complete";

  const showFooterActions =
    !isStreaming &&
    (hasTextPart ||
      isImageComplete ||
      Boolean(webSearch) ||
      mcpToolCalls.length > 0 ||
      documentArtifacts.length > 0);

  const isCanvasSelected =
    Boolean(canvasArtifact) && activeCanvasId === canvasArtifact?.id;

  const liveStatus = !hasTextPart && !hasImageToolPart
    ? resolveLiveAssistantStatus({
        isStreaming,
        hasContent: false,
        isImageMessage: isImageTurn,
        webSearch,
        mcpToolCalls,
      })
    : null;

  return (
    <article className="animate-gemini-enter mx-auto flex w-full max-w-177 min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3.5">
      <div className="flex shrink-0 items-center gap-2 sm:mt-0.5">
        <GeminiSparkleIcon
          className="size-5.5 sm:size-6"
          isStreaming={isStreaming}
        />
        {persisted?.singleModelId ? (
          <Badge
            variant="secondary"
            className="h-6 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted sm:hidden"
          >
            {getChatModelLabel(persisted.singleModelId)}
          </Badge>
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        {persisted?.singleModelId ? (
          <div className="mb-2 hidden items-center gap-2 sm:flex">
            <Badge
              variant="secondary"
              className="h-6 gap-1.5 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted"
            >
              {getChatModelLabel(persisted.singleModelId)}
            </Badge>
          </div>
        ) : null}

        {persisted?.thinkingSummary ? (
          <AssistantThinkingSection
            summary={persisted.thinkingSummary}
            durationSec={persisted.thinkingDurationSec}
          />
        ) : null}

        {isDisplayableWebSearchState(webSearch) ? (
          <WebSearchSourcesTriggerChip
            messageId={messageId}
            webSearch={webSearch}
          />
        ) : null}

        {mcpToolCalls.length > 0 ? (
          <McpToolCard calls={mcpToolCalls} />
        ) : null}

        {/* Fallback image card when persisted or awaiting tool-call part */}
        {!hasImageToolPart && derived.generatedImage ? (
          <ImageGenerationCard
            item={derived.generatedImage}
            aspectRatio={derived.generatedImage.aspectRatio}
            onRetry={handleRedo}
            onEdit={handleEditImagePrompt}
          />
        ) : null}

        {/* Iterate directly over message.parts from useChat */}
        {parts.map((part, index) => {
          if (isTextUIPart(part)) {
            if (!part.text) return null;
            return (
              <MarkdownContent
                key={`text-${index}`}
                content={part.text}
                onOpenCodeInCanvas={handleOpenCodeInCanvas}
              />
            );
          }

          if (isImageToolPart(part)) {
            const imageItem = deriveImageFromToolPart(part, {
              id: persisted?.generatedImage?.id ?? messageId,
              originalPrompt:
                persisted?.generatedImage?.originalPrompt ?? "",
              aspectRatio: persisted?.generatedImage?.aspectRatio,
              steps: persisted?.generatedImage?.steps,
              parentImageId: persisted?.generatedImage?.parentImageId,
              sourceAttachmentName:
                persisted?.generatedImage?.sourceAttachmentName,
            });
            if (!imageItem) return null;

            return (
              <ImageGenerationCard
                key={`tool-${part.toolCallId}`}
                item={imageItem}
                aspectRatio={imageItem.aspectRatio}
                onRetry={handleRedo}
                onEdit={
                  part.state === "output-available"
                    ? handleEditImagePrompt
                    : undefined
                }
              />
            );
          }

          return null;
        })}

        {liveStatus ? <LiveStatusIndicator status={liveStatus} /> : null}

        {isLatestLiveMessage &&
        chatStatus === "error" &&
        chatError &&
        !hasTextPart &&
        !hasImageToolPart ? (
          <MarkdownContent
            content={`**Request error:** ${chatError.message}`}
            onOpenCodeInCanvas={handleOpenCodeInCanvas}
          />
        ) : null}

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

        {canvasArtifact ? (
          <AssistantCanvasCard
            artifact={canvasArtifact}
            isSelected={isCanvasSelected}
            onOpen={handleOpenCanvasArtifact}
          />
        ) : null}

        {showFooterActions ? (
          <AssistantMessageActions
            conversationId={activeConversationId}
            messageId={messageId}
            content={derived.textContent || persisted?.content || ""}
            feedback={persisted?.feedback}
            onRedo={handleRedo}
            onOpenCanvas={handleOpenCodeInCanvas}
          />
        ) : null}
      </div>
    </article>
  );
});
