import type { ThunkAction, UnknownAction } from "@reduxjs/toolkit";
import { createEntityId, waitCancelable } from "@/lib/gemini/asyncUtils";
import {
  isMarkdownLanguage,
  parseCanvasInput,
} from "@/lib/gemini/canvasContent";
import {
  buildGeminiResponse,
  deriveConversationTitle,
} from "@/lib/gemini/response-engine";
import type {
  GeminiAttachment,
  GeminiCanvasArtifact,
  GeminiComposerMode,
  GeminiConversation,
  GeminiGem,
  GeminiMessage,
  GeminiModelId,
  GeminiToolId,
} from "@/types/gemini";
import { resetStream } from "./arenaStreamSlice";
import {
  addAttachments,
  clearAttachments,
  removeAttachment,
  resetComposerInput,
  setActiveTool,
  setDraft,
  setIsStreaming,
} from "./composerSlice";
import {
  addGem,
  appendAssistantDelta,
  appendConversationTurn,
  clearAllConversations,
  deleteConversation,
  finalizeAssistantMessage,
  prependConversation,
  replaceHistoryFromIndex,
  resetAssistantMessageForRegenerate,
  setAssistantMetadata,
  stopAllStreamingMessages,
  syncCanvasArtifactContent,
} from "./conversationsSlice";
import type { RootState } from "./index";
import { selectActiveConversation, selectActiveGem } from "./selectors";
import type { WorkspaceRuntime } from "./workspaceRuntime";
import {
  openCanvasArtifact,
  resetForNewChat,
  setActiveCanvas,
  setActiveConversationId,
  setActiveGemId,
  setActiveView,
  setCanvasOpen,
  setIsTemporaryMode,
  updateActiveCanvasDraft,
} from "./workspaceUiSlice";

export type AppThunk<ReturnType = void> = ThunkAction<
  ReturnType,
  RootState,
  WorkspaceRuntime,
  UnknownAction
>;

function buildPendingAssistantMessage(params: {
  modelId: GeminiModelId;
  composerMode: GeminiComposerMode;
  toolId: GeminiToolId | null;
  createdAt: number;
}): GeminiMessage {
  return {
    id: createEntityId("msg"),
    role: "assistant",
    content: "",
    createdAt: params.createdAt,
    modelId: params.modelId,
    composerMode: params.composerMode,
    toolId: params.toolId,
    isStreaming: true,
  };
}

export const stopStreamingThunk =
  (): AppThunk => (dispatch, _getState, runtime) => {
    runtime.abortStream();
    dispatch(setIsStreaming(false));
    dispatch(stopAllStreamingMessages());
  };

const streamAssistantIntoConversationThunk =
  (params: {
    conversationId: string;
    assistantMessageId: string;
    prompt: string;
    modelId: GeminiModelId;
    composerMode?: GeminiComposerMode;
    toolId: GeminiToolId | null;
    attachments?: GeminiAttachment[];
    gem?: GeminiGem | null;
  }): AppThunk<Promise<void>> =>
  async (dispatch, getState, runtime) => {
    const controller = runtime.createStreamController();
    dispatch(setIsStreaming(true));

    const initialDelay =
      params.modelId === "pro"
        ? 260
        : params.modelId === "thinking"
          ? 200
          : 100;

    if (!(await waitCancelable(initialDelay, controller.signal))) {
      return;
    }

    const generated = buildGeminiResponse({
      prompt: params.prompt,
      modelId: params.modelId,
      composerMode: params.composerMode,
      toolId: params.toolId,
      attachments: params.attachments,
      gem: params.gem,
      customInstructions: getState().conversations.settings.customInstructions,
    });

    if (controller.signal.aborted) return;

    if (generated.canvasArtifact) {
      dispatch(openCanvasArtifact(generated.canvasArtifact));
    }

    dispatch(
      setAssistantMetadata({
        conversationId: params.conversationId,
        messageId: params.assistantMessageId,
        thinkingSummary: generated.thinkingSummary,
        thinkingDurationSec: generated.thinkingDurationSec,
        canvasArtifact: generated.canvasArtifact,
        generatedVisual: generated.generatedVisual,
      }),
    );

    const tokens = generated.content.split(/(\s+)/);
    const tokensPerTick = Math.max(4, Math.ceil(tokens.length / 65));
    let cursor = 0;

    while (cursor < tokens.length && !controller.signal.aborted) {
      const nextCursor = Math.min(cursor + tokensPerTick, tokens.length);
      const delta = tokens.slice(cursor, nextCursor).join("");
      cursor = nextCursor;

      if (delta) {
        dispatch(
          appendAssistantDelta({
            conversationId: params.conversationId,
            messageId: params.assistantMessageId,
            delta,
            updatedAt: Date.now(),
          }),
        );
      }

      if (
        cursor < tokens.length &&
        !(await waitCancelable(28, controller.signal))
      ) {
        break;
      }
    }

    if (!controller.signal.aborted && runtime.isCurrentController(controller)) {
      dispatch(
        finalizeAssistantMessage({
          conversationId: params.conversationId,
          messageId: params.assistantMessageId,
          finalContent: generated.content,
        }),
      );
      runtime.clearControllerIfCurrent(controller);
      dispatch(setIsStreaming(false));
    }
  };

export const sendPromptThunk =
  (overridePrompt?: string, overrideTool?: GeminiToolId | null): AppThunk =>
  (dispatch, getState) => {
    const state = getState();
    const {
      selectedModel,
      composerMode,
      activeTool,
      draft,
      attachments,
    } = state.composer;
    const { activeConversationId, isTemporaryMode, activeGemId } =
      state.workspaceUi;
    const activeGem = selectActiveGem(state);

    const promptText = (overridePrompt ?? draft).trim();
    const toolUsed = overrideTool !== undefined ? overrideTool : activeTool;

    if (!promptText && attachments.length === 0) return;

    const now = Date.now();
    const userMessage: GeminiMessage = {
      id: createEntityId("msg"),
      role: "user",
      content: promptText || `Attached ${attachments.length} file(s)`,
      createdAt: now,
      modelId: selectedModel,
      composerMode,
      toolId: toolUsed,
      attachments: attachments.length > 0 ? [...attachments] : undefined,
    };

    const assistantMessage = buildPendingAssistantMessage({
      modelId: selectedModel,
      composerMode,
      toolId: toolUsed,
      createdAt: now + 1,
    });

    let targetConversationId = activeConversationId;

    if (!targetConversationId) {
      targetConversationId = createEntityId("conv");
      const newConversation: GeminiConversation = {
        id: targetConversationId,
        title: isTemporaryMode
          ? "Temporary chat"
          : deriveConversationTitle(userMessage.content),
        updatedAt: now,
        pinned: false,
        isTemporary: isTemporaryMode,
        isTask: composerMode === "task",
        gemId: activeGemId,
        messages: [userMessage, assistantMessage],
      };
      dispatch(prependConversation(newConversation));
      dispatch(setActiveConversationId(targetConversationId));
    } else {
      dispatch(
        appendConversationTurn({
          conversationId: targetConversationId,
          messages: [userMessage, assistantMessage],
          updatedAt: now,
        }),
      );
    }

    dispatch(setActiveView("chat"));
    if (overridePrompt === undefined) {
      dispatch(setDraft(""));
    }
    dispatch(clearAttachments());

    void dispatch(
      streamAssistantIntoConversationThunk({
        conversationId: targetConversationId,
        assistantMessageId: assistantMessage.id,
        prompt: userMessage.content,
        modelId: selectedModel,
        composerMode,
        toolId: toolUsed,
        attachments: userMessage.attachments,
        gem: activeGem,
      }),
    );
  };

export const startNewChatThunk = (): AppThunk => (dispatch) => {
  dispatch(stopStreamingThunk());
  dispatch(resetStream());
  dispatch(resetForNewChat());
  dispatch(resetComposerInput());
};

export const toggleTemporaryModeThunk =
  (): AppThunk => (dispatch, getState) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    const nextTemporary = !getState().workspaceUi.isTemporaryMode;
    dispatch(resetForNewChat());
    dispatch(setIsTemporaryMode(nextTemporary));
  };

export const selectConversationThunk =
  (id: string): AppThunk =>
  (dispatch, getState) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    dispatch(setActiveConversationId(id));
    dispatch(setActiveView("chat"));
    dispatch(setIsTemporaryMode(false));

    const target = getState().conversations.items.find((conv) => conv.id === id);
    const lastArtifact = [...(target?.messages ?? [])]
      .reverse()
      .find((msg) => msg.canvasArtifact)?.canvasArtifact;
    dispatch(setActiveCanvas(lastArtifact ?? null));
    dispatch(setCanvasOpen(false));
  };

export const selectGemThunk = (gemId: string): AppThunk => (dispatch) => {
  dispatch(stopStreamingThunk());
  dispatch(resetStream());
  dispatch(setActiveConversationId(null));
  dispatch(setActiveGemId(gemId));
  dispatch(setActiveView("chat"));
  dispatch(setIsTemporaryMode(false));
  dispatch(setCanvasOpen(false));
};

export const createAndSelectGemThunk =
  (gemInput: Omit<GeminiGem, "id">): AppThunk =>
  (dispatch) => {
    const created: GeminiGem = {
      ...gemInput,
      id: createEntityId("gem"),
    };
    dispatch(addGem(created));
    dispatch(selectGemThunk(created.id));
  };

export const addAttachmentsThunk =
  (files: FileList | File[]): AppThunk =>
  (dispatch, _getState, runtime) => {
    const created: GeminiAttachment[] = Array.from(files).map((file) => {
      const previewUrl = file.type.startsWith("image/")
        ? runtime.trackObjectUrl(URL.createObjectURL(file))
        : undefined;
      return {
        id: createEntityId("att"),
        name: file.name,
        size: file.size,
        mimeType: file.type || "application/octet-stream",
        previewUrl,
      };
    });
    dispatch(addAttachments(created));
  };

export const removeAttachmentThunk =
  (id: string): AppThunk =>
  (dispatch, getState, runtime) => {
    const target = getState().composer.attachments.find(
      (item) => item.id === id,
    );
    runtime.revokeObjectUrl(target?.previewUrl);
    dispatch(removeAttachment(id));
  };

export const deleteConversationThunk =
  (id: string): AppThunk =>
  (dispatch, getState, runtime) => {
    const state = getState();
    const target = state.conversations.items.find((conv) => conv.id === id);
    if (target) {
      runtime.revokeMessageAttachmentUrls(target.messages);
    }

    if (state.workspaceUi.activeConversationId === id) {
      dispatch(stopStreamingThunk());
      dispatch(setActiveConversationId(null));
      dispatch(setCanvasOpen(false));
      dispatch(setActiveCanvas(null));
    }
    dispatch(deleteConversation(id));
  };

export const editUserMessageThunk =
  (messageId: string, newContent: string): AppThunk =>
  (dispatch, getState, runtime) => {
    const state = getState();
    const activeConversation = selectActiveConversation(state);
    if (!activeConversation) return;

    const msgIndex = activeConversation.messages.findIndex(
      (msg) => msg.id === messageId,
    );
    if (msgIndex === -1) return;

    dispatch(stopStreamingThunk());

    const droppedMessages = activeConversation.messages.slice(msgIndex + 1);
    runtime.revokeMessageAttachmentUrls(droppedMessages);

    const originalMsg = activeConversation.messages[msgIndex]!;
    const { selectedModel, composerMode, activeTool } = state.composer;
    const now = Date.now();
    const updatedUserMsg: GeminiMessage = {
      ...originalMsg,
      content: newContent,
      createdAt: now,
    };
    const toolId = originalMsg.toolId ?? activeTool;
    const assistantMsg = buildPendingAssistantMessage({
      modelId: selectedModel,
      composerMode,
      toolId,
      createdAt: now + 1,
    });

    dispatch(
      replaceHistoryFromIndex({
        conversationId: activeConversation.id,
        truncateFromIndex: msgIndex,
        replacementMessages: [updatedUserMsg, assistantMsg],
        updatedAt: now,
      }),
    );

    void dispatch(
      streamAssistantIntoConversationThunk({
        conversationId: activeConversation.id,
        assistantMessageId: assistantMsg.id,
        prompt: newContent,
        modelId: selectedModel,
        composerMode,
        toolId,
        attachments: originalMsg.attachments,
        gem: selectActiveGem(state),
      }),
    );
  };

export const regenerateAssistantThunk =
  (assistantMessageId: string): AppThunk =>
  (dispatch, getState) => {
    const state = getState();
    const activeConversation = selectActiveConversation(state);
    if (!activeConversation) return;

    const idx = activeConversation.messages.findIndex(
      (msg) => msg.id === assistantMessageId,
    );
    if (idx <= 0) return;

    const userPromptMsg = [...activeConversation.messages.slice(0, idx)]
      .reverse()
      .find((msg) => msg.role === "user");
    if (!userPromptMsg) return;

    dispatch(stopStreamingThunk());
    dispatch(
      resetAssistantMessageForRegenerate({
        conversationId: activeConversation.id,
        messageId: assistantMessageId,
      }),
    );

    const { selectedModel, composerMode } = state.composer;
    void dispatch(
      streamAssistantIntoConversationThunk({
        conversationId: activeConversation.id,
        assistantMessageId,
        prompt: userPromptMsg.content,
        modelId: selectedModel,
        composerMode,
        toolId: userPromptMsg.toolId ?? null,
        attachments: userPromptMsg.attachments,
        gem: selectActiveGem(state),
      }),
    );
  };

export const openArtifactFromLibraryThunk =
  (conversationId: string, artifact: GeminiCanvasArtifact): AppThunk =>
  (dispatch) => {
    dispatch(selectConversationThunk(conversationId));
    dispatch(openCanvasArtifact(artifact));
  };

export const startStarterPromptThunk =
  (prompt: string): AppThunk =>
  (dispatch) => {
    dispatch(startNewChatThunk());
    dispatch(sendPromptThunk(prompt));
  };

export const openCodeInCanvasThunk =
  (code: string, language: string): AppThunk =>
  (dispatch) => {
    const normalizedLang = language.trim().toLowerCase();
    const isHtml = normalizedLang === "html";
    const isDocument = isMarkdownLanguage(normalizedLang);
    const parsedContent = parseCanvasInput(code, normalizedLang);

    const artifact: GeminiCanvasArtifact = {
      id: createEntityId("canvas"),
      title: isHtml
        ? "HTML Preview"
        : isDocument
          ? "Response Preview"
          : `${language.toUpperCase()} Snippet`,
      language,
      kind: isHtml ? "html" : isDocument ? "document" : "code",
      content: parsedContent,
      updatedAt: Date.now(),
    };
    dispatch(openCanvasArtifact(artifact));
  };

export const updateActiveCanvasContentThunk =
  (content: string): AppThunk =>
  (dispatch, getState) => {
    const state = getState();
    const activeCanvas = state.workspaceUi.activeCanvas;
    if (!activeCanvas) return;

    const updatedAt = Date.now();
    dispatch(updateActiveCanvasDraft({ content, updatedAt }));

    const activeConversationId = state.workspaceUi.activeConversationId;
    if (activeConversationId) {
      dispatch(
        syncCanvasArtifactContent({
          conversationId: activeConversationId,
          artifact: { ...activeCanvas, content, updatedAt },
        }),
      );
    }
  };

export const editImagePromptThunk =
  (prompt: string): AppThunk =>
  (dispatch) => {
    dispatch(setActiveView("chat"));
    dispatch(setActiveTool("create-images"));
    dispatch(setDraft(prompt));
  };

export const clearAllHistoryThunk =
  (): AppThunk => (dispatch, _getState, runtime) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    runtime.revokeAllObjectUrls();
    dispatch(clearAllConversations());
    dispatch(setActiveConversationId(null));
    dispatch(setActiveCanvas(null));
    dispatch(setCanvasOpen(false));
  };
