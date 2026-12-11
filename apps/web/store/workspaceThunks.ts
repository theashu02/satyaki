import type { ThunkAction, UnknownAction } from "@reduxjs/toolkit";
import { isImageMessageOrThread } from "@/hooks/compareStreamHelpers";
import { createEntityId } from "@/lib/gemini/asyncUtils";
import {
  isMarkdownLanguage,
  parseCanvasInput,
} from "@/lib/gemini/canvasContent";
import type {
  GeminiAttachment,
  GeminiCanvasArtifact,
  GeminiGem,
  GeminiMessage,
} from "@/types/gemini";
import { setResponseMode } from "./arenaConfigSlice";
import { resetStream } from "./arenaStreamSlice";
import {
  addAttachments,
  removeAttachment,
  resetComposerInput,
  setActiveTool,
  setDraft,
  setIsStreaming,
  setUnlinkedEditConversationId,
} from "./composerSlice";
import {
  addGem,
  clearAllConversations,
  deleteConversation,
  pruneTemporaryConversations,
  stopAllStreamingMessages,
  syncCanvasArtifactContent,
} from "./conversationsSlice";
import type { RootState } from "./index";
import type { WorkspaceRuntime } from "./workspaceRuntime";
import {
  openCanvasArtifact,
  resetForNewChat,
  setActiveCanvas,
  setActiveConversationId,
  setActiveGemId,
  setCanvasOpen,
  setIsTemporaryMode,
  updateActiveCanvasDraft,
} from "./workspaceUiSlice";

type AppThunk<ReturnType = void> = ThunkAction<
  ReturnType,
  RootState,
  WorkspaceRuntime,
  UnknownAction
>;

function getConversationMessages(
  state: RootState,
  messageIds: readonly string[],
): GeminiMessage[] {
  const messages: GeminiMessage[] = [];
  for (const msgId of messageIds) {
    const msg = state.conversations.messagesById[msgId];
    if (msg) messages.push(msg);
  }
  return messages;
}

function cleanupInactiveTemporaryConversations(
  dispatch: (action: UnknownAction) => void,
  getState: () => RootState,
  runtime: WorkspaceRuntime,
  keepConversationId?: string | null,
): void {
  const state = getState();
  let hasStaleTemp = false;
  for (const id of state.conversations.order) {
    const conv = state.conversations.byId[id];
    if (conv?.isTemporary && conv.id !== keepConversationId) {
      hasStaleTemp = true;
      runtime.revokeMessageAttachmentUrls(
        getConversationMessages(state, conv.messageIds),
      );
    }
  }
  if (hasStaleTemp) {
    dispatch(pruneTemporaryConversations(keepConversationId));
  }
}

export const stopStreamingThunk =
  (): AppThunk => (dispatch, _getState, runtime) => {
    runtime.abortStream();
    dispatch(setIsStreaming(false));
    dispatch(stopAllStreamingMessages());
  };

export const revokeMessageAttachmentsThunk =
  (messages: GeminiMessage[]): AppThunk =>
  (_dispatch, _getState, runtime) => {
    runtime.revokeMessageAttachmentUrls(messages);
  };

export const startNewChatThunk =
  (): AppThunk => (dispatch, getState, runtime) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    for (const attachment of getState().composer.attachments) {
      runtime.revokeObjectUrl(attachment.previewUrl);
    }
    cleanupInactiveTemporaryConversations(dispatch, getState, runtime, null);
    dispatch(resetForNewChat());
    dispatch(resetComposerInput());
  };

export const toggleTemporaryModeThunk =
  (): AppThunk => (dispatch, getState, runtime) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    const nextTemporary = !getState().workspaceUi.isTemporaryMode;
    cleanupInactiveTemporaryConversations(dispatch, getState, runtime, null);
    dispatch(resetForNewChat());
    dispatch(setIsTemporaryMode(nextTemporary));
  };

export const selectConversationThunk =
  (id: string): AppThunk =>
  (dispatch, getState, runtime) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    cleanupInactiveTemporaryConversations(dispatch, getState, runtime, id);
    dispatch(setActiveConversationId(id));
    dispatch(setIsTemporaryMode(false));

    const stateAfter = getState();
    const target = stateAfter.conversations.byId[id];
    const targetMessages = target
      ? getConversationMessages(stateAfter, target.messageIds)
      : [];
    const lastMsg = targetMessages[targetMessages.length - 1];
    const isImageThread = isImageMessageOrThread(lastMsg);
    if (isImageThread) {
      dispatch(setResponseMode("single"));
      dispatch(setActiveTool("create-images"));
    } else if (stateAfter.composer.activeTool === "create-images") {
      dispatch(setActiveTool(null));
    }

    dispatch(setUnlinkedEditConversationId(null));
    let lastArtifact: GeminiCanvasArtifact | null = null;
    for (let i = targetMessages.length - 1; i >= 0; i -= 1) {
      const candidate = targetMessages[i]?.canvasArtifact;
      if (candidate) {
        lastArtifact = candidate;
        break;
      }
    }
    dispatch(setActiveCanvas(lastArtifact));
    dispatch(setCanvasOpen(false));
  };

export const enterCreateImageModeThunk =
  (): AppThunk => (dispatch, getState, runtime) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    cleanupInactiveTemporaryConversations(dispatch, getState, runtime, null);
    dispatch(resetForNewChat());
    dispatch(setIsTemporaryMode(false));
    dispatch(setResponseMode("single"));
    dispatch(setActiveTool("create-images"));
    dispatch(setUnlinkedEditConversationId(null));
  };

export const selectGemThunk =
  (gemId: string): AppThunk =>
  (dispatch, getState, runtime) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    cleanupInactiveTemporaryConversations(dispatch, getState, runtime, null);
    dispatch(setActiveConversationId(null));
    dispatch(setActiveGemId(gemId));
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
    const target = state.conversations.byId[id];
    if (target) {
      runtime.revokeMessageAttachmentUrls(
        getConversationMessages(state, target.messageIds),
      );
    }

    if (state.workspaceUi.activeConversationId === id) {
      dispatch(stopStreamingThunk());
      dispatch(setActiveConversationId(null));
      dispatch(setCanvasOpen(false));
      dispatch(setActiveCanvas(null));
    }
    dispatch(deleteConversation(id));
  };

export const openArtifactFromLibraryThunk =
  (conversationId: string, artifact: GeminiCanvasArtifact): AppThunk =>
  (dispatch) => {
    dispatch(selectConversationThunk(conversationId));
    dispatch(openCanvasArtifact(artifact));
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
    dispatch(setResponseMode("single"));
    dispatch(setActiveTool("create-images"));
    dispatch(setUnlinkedEditConversationId(null));
    dispatch(setDraft(prompt));
  };

export const clearAllHistoryThunk =
  (): AppThunk => (dispatch, _getState, runtime) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    runtime.revokeAllObjectUrls();
    dispatch(clearAllConversations());
    dispatch(resetForNewChat());
    dispatch(resetComposerInput());
  };
