"use client";

import { memo, useCallback, useMemo } from "react";
import { Badge } from "@repo/ui/badge";
import { getChatModelLabel } from "@/common";
import {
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
import { ASSISTANT_ROW_STYLES as s } from "@/css/chat.styles";
import { GeminiSparkleIcon } from "../workspace/geminiIcons";
import { AssistantCanvasCard } from "./assistantCanvasCard";
import { AssistantMessageActions } from "./assistantMessageActions";
import {
  AssistantMessageParts,
  DocumentArtifactMessageCard,
  MarkdownContent,
  McpToolCard,
} from "./assistantMessageParts";
import { AssistantThinkingSection } from "./assistantThinkingSection";
import {
  useChatStreamActions,
  useChatStreamStatus,
  useIsLatestLiveMessage,
  useLiveMessage,
} from "./chatStreamContext";
import { LiveStatusIndicator } from "./liveStatusIndicator";
import { WebSearchSourcesTriggerChip } from "./webSearchSourcesPanel";

export const AssistantMessageRow = memo(function AssistantMessageRow({
  messageId,
}: {
  messageId: string;
}) {
  const dispatch = useAppDispatch();
  const { regenerateAssistantMessage } = useChatStreamActions();
  const { status: chatStatus, error: chatError } = useChatStreamStatus();
  const liveMessage = useLiveMessage(messageId);
  const isLatestLiveMessage = useIsLatestLiveMessage(messageId);

  const persisted = useAppSelector((state) => selectMessageById(state, messageId));
  const activeConversationId = useAppSelector((state) => state.workspaceUi.activeConversationId);
  const activeCanvasId = useAppSelector((state) =>
    state.workspaceUi.isCanvasOpen ? (state.workspaceUi.activeCanvas?.id ?? null) : null,
  );

  const isStreaming =
    (isLatestLiveMessage && (chatStatus === "submitted" || chatStatus === "streaming")) ||
    Boolean(persisted?.isStreaming);

  const parts = useMemo(() => getMessageParts(liveMessage ?? persisted), [liveMessage, persisted]);

  const derived = useMemo(
    () =>
      deriveMessageViewFromParts(parts, {
        id: messageId,
        existingImage: persisted?.generatedImage,
        existingWebSearch: persisted?.webSearch,
        existingMcpCalls: persisted?.mcpToolCalls,
      }),
    [messageId, parts, persisted?.generatedImage, persisted?.mcpToolCalls, persisted?.webSearch],
  );

  const originalImagePrompt =
    derived.generatedImage?.originalPrompt ?? persisted?.generatedImage?.originalPrompt;
  const canvasArtifact = persisted?.canvasArtifact;

  const handleOpenCodeInCanvas = useCallback(
    (code: string, language: string) => {
      dispatch(openCodeInCanvasThunk(code, language));
    },
    [dispatch],
  );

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

  const hasTextPart = derived.textContent.length > 0;
  const hasImageToolPart = parts.some(isImageToolPart);
  const isImageTurn = persisted?.toolId === "create-images" || Boolean(derived.generatedImage);
  const webSearch = derived.webSearch;
  const mcpToolCalls =
    derived.mcpToolCalls.length > 0 ? derived.mcpToolCalls : persisted?.mcpToolCalls;
  const documentArtifacts = persisted?.documentArtifacts;
  const modelLabel = persisted?.singleModelId ? getChatModelLabel(persisted.singleModelId) : null;

  const showFooterActions =
    !isStreaming &&
    (hasTextPart ||
      derived.generatedImage?.stage === "complete" ||
      Boolean(webSearch) ||
      Boolean(mcpToolCalls?.length) ||
      Boolean(documentArtifacts?.length));

  const liveStatus =
    !hasTextPart && !hasImageToolPart
      ? resolveLiveAssistantStatus({
          isStreaming,
          hasContent: false,
          isImageMessage: isImageTurn,
          webSearch,
          mcpToolCalls,
        })
      : null;

  const showRequestError =
    isLatestLiveMessage &&
    chatStatus === "error" &&
    Boolean(chatError) &&
    !hasTextPart &&
    !hasImageToolPart;

  return (
    <article className={s.article}>
      <div className={s.avatarCol}>
        <GeminiSparkleIcon className={s.sparkle} isStreaming={isStreaming} />
        {modelLabel ? (
          <Badge variant="secondary" className={s.badgeMobile}>
            {modelLabel}
          </Badge>
        ) : null}
      </div>

      <div className={s.bodyCol}>
        {modelLabel ? (
          <div className={s.badgeDesktopWrap}>
            <Badge variant="secondary" className={s.badgeDesktop}>
              {modelLabel}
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
          <WebSearchSourcesTriggerChip messageId={messageId} webSearch={webSearch} />
        ) : null}

        {mcpToolCalls?.length ? <McpToolCard calls={mcpToolCalls} /> : null}

        <AssistantMessageParts
          messageId={messageId}
          parts={parts}
          isStreaming={isStreaming}
          hasImageToolPart={hasImageToolPart}
          persistedImage={persisted?.generatedImage}
          derivedImage={derived.generatedImage}
          onRetryImage={handleRedo}
          onEditImage={handleEditImagePrompt}
          onOpenCodeInCanvas={handleOpenCodeInCanvas}
        />

        {liveStatus ? <LiveStatusIndicator status={liveStatus} /> : null}

        {showRequestError && chatError ? (
          <MarkdownContent
            content={`**Request error:** ${chatError.message}`}
            onOpenCodeInCanvas={handleOpenCodeInCanvas}
          />
        ) : null}

        {documentArtifacts?.length && activeConversationId ? (
          <div className={s.docsWrap}>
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
            isSelected={activeCanvasId === canvasArtifact.id}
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
