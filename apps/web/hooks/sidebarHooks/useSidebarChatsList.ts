"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { decodeRouteParam } from "@/common";
import {
  areVisibleConversationListsEqual,
  makeSelectVisibleConversations,
  renameConversation,
  selectConversationThunk,
  setMobileSidebarOpen,
  type ChatFilterMode,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

export function useSidebarChatsList(isMobile: boolean) {
  const dispatch = useAppDispatch();
  const params = useParams<{ conversationId?: string | string[] }>();
  const rawConversationId = Array.isArray(params?.conversationId)
    ? params.conversationId[0]
    : params?.conversationId;
  const activeRouteConversationId = rawConversationId ? decodeRouteParam(rawConversationId) : null;

  const [chatsExpanded, setChatsExpanded] = useState(true);
  const [chatFilter, setChatFilter] = useState<ChatFilterMode>("all");
  const [editingChatId, setEditingChatId] = useState<string | null>(null);

  const selectVisible = useMemo(makeSelectVisibleConversations, []);
  const visibleConversations = useAppSelector(
    (state) => selectVisible(state, chatFilter),
    areVisibleConversationListsEqual,
  );

  const handleSelectConversation = useCallback(
    (id: string) => {
      if (activeRouteConversationId !== id) {
        dispatch(selectConversationThunk(id));
      }
      if (isMobile) {
        dispatch(setMobileSidebarOpen(false));
      }
    },
    [activeRouteConversationId, dispatch, isMobile],
  );

  const handleCommitRename = useCallback(
    (id: string, nextTitle: string) => {
      dispatch(renameConversation({ id, title: nextTitle }));
      setEditingChatId(null);
    },
    [dispatch],
  );

  const handleCancelRename = useCallback(() => setEditingChatId(null), []);

  return {
    activeRouteConversationId,
    chatsExpanded,
    setChatsExpanded,
    chatFilter,
    setChatFilter,
    editingChatId,
    setEditingChatId,
    visibleConversations,
    handleSelectConversation,
    handleCommitRename,
    handleCancelRename,
  };
}
