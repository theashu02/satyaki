import type { ThunkAction, UnknownAction } from "@reduxjs/toolkit";
import type { GeminiMessage } from "@/common/types";
import type { RootState } from "../index";
import { setIsStreaming } from "../slices/composerSlice";
import {
  pruneTemporaryConversations,
  stopAllStreamingMessages,
} from "../slices/conversations";
import type { WorkspaceRuntime } from "../workspaceRuntime";

export type AppThunk<ReturnType = void> = ThunkAction<
  ReturnType,
  RootState,
  WorkspaceRuntime,
  UnknownAction
>;

export function getConversationMessages(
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

export function cleanupInactiveTemporaryConversations(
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
