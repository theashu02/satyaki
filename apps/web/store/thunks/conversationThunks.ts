import { isImageMessageOrThread } from "@/hooks/chat/helpers";
import type { GeminiGem } from "@/common/types";
import { createEntityId } from "@/common/utils/async";
import { resetStream } from "../slices/chatStreamSlice";
import {
  resetComposerInput,
  setActiveTool,
  setUnlinkedEditConversationId,
} from "../slices/composerSlice";
import {
  addGem,
  clearAllConversations,
  deleteConversation,
} from "../slices/conversations";
import {
  resetForNewChat,
  setActiveCanvas,
  setActiveConversationId,
  setActiveGemId,
  setCanvasOpen,
  setIsTemporaryMode,
} from "../slices/workspaceUiSlice";
import {
  cleanupInactiveTemporaryConversations,
  getConversationMessages,
  stopStreamingThunk,
  type AppThunk,
} from "./shared";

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
      dispatch(setActiveTool("create-images"));
    } else if (stateAfter.composer.activeTool === "create-images") {
      dispatch(setActiveTool(null));
    }

    dispatch(setUnlinkedEditConversationId(null));
    let lastArtifact = null;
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

export const clearAllHistoryThunk =
  (): AppThunk => (dispatch, _getState, runtime) => {
    dispatch(stopStreamingThunk());
    dispatch(resetStream());
    runtime.revokeAllObjectUrls();
    dispatch(clearAllConversations());
    dispatch(resetForNewChat());
    dispatch(resetComposerInput());
  };
