"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SatyakiComposerMode, SatyakiToolId } from "@/lib/tools";
import { chatKeys } from "./keys";

export type ChatFilterMode = "all" | "pinned" | "tasks";

export interface SatyakiConversationSummary {
  id: string;
  title: string;
  pinned: boolean;
  isTask?: boolean;
  hasCanvasArtifact?: boolean;
  updatedAt: number;
}

const EMPTY_CONVERSATIONS: SatyakiConversationSummary[] = [];

export function filterVisibleConversations(
  conversations: readonly SatyakiConversationSummary[],
  filter: ChatFilterMode,
): SatyakiConversationSummary[] {
  return conversations
    .filter((conv) => {
      if (filter === "pinned") return conv.pinned;
      if (filter === "tasks") return Boolean(conv.isTask);
      return true;
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
}

// Replace queryFn and mutationFns with /api/chats calls once backend routes exist.
export function useChatsQuery() {
  return useQuery({
    queryKey: chatKeys.list(),
    queryFn: async (): Promise<SatyakiConversationSummary[]> => EMPTY_CONVERSATIONS,
    staleTime: Infinity,
  });
}

export function useConversationById(id: string | null): SatyakiConversationSummary | null {
  const { data } = useChatsQuery();
  if (!id || !data) return null;
  return data.find((conv) => conv.id === id) ?? null;
}

function updateCachedChats(
  queryClient: ReturnType<typeof useQueryClient>,
  updater: (prev: SatyakiConversationSummary[]) => SatyakiConversationSummary[],
) {
  const queryKey = chatKeys.list();
  const previous = queryClient.getQueryData<SatyakiConversationSummary[]>(queryKey);
  queryClient.setQueryData<SatyakiConversationSummary[]>(queryKey, (old = []) => updater(old));
  return { previous, queryKey };
}

export function useRenameChatMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { id: string; title: string }) => input,
    onMutate: async ({ id, title }) => {
      await queryClient.cancelQueries({ queryKey: chatKeys.list() });
      return updateCachedChats(queryClient, (list) =>
        list.map((conv) => (conv.id === id ? { ...conv, title, updatedAt: Date.now() } : conv)),
      );
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.queryKey, context.previous);
      }
    },
  });
}

export function useTogglePinChatMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => id,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: chatKeys.list() });
      return updateCachedChats(queryClient, (list) =>
        list.map((conv) => (conv.id === id ? { ...conv, pinned: !conv.pinned } : conv)),
      );
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.queryKey, context.previous);
      }
    },
  });
}

export function useDeleteChatMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => id,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: chatKeys.list() });
      return updateCachedChats(queryClient, (list) => list.filter((conv) => conv.id !== id));
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.queryKey, context.previous);
      }
    },
  });
}

export interface SendPromptPayload {
  prompt: string;
  toolId: SatyakiToolId | null;
  mode: SatyakiComposerMode;
  modelId: string;
  isTemporary: boolean;
  files: File[];
}

export function useSendPromptMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    // Replace with POST /api/chats when backend route is ready.
    mutationFn: async (payload: SendPromptPayload): Promise<SatyakiConversationSummary> => ({
      id: crypto.randomUUID(),
      title: payload.prompt.slice(0, 60) || payload.files[0]?.name || "New chat",
      pinned: false,
      isTask: payload.mode === "task",
      hasCanvasArtifact: payload.toolId === "canvas",
      updatedAt: Date.now(),
    }),
    onSuccess: (created, payload) => {
      if (payload.isTemporary) return;
      queryClient.setQueryData<SatyakiConversationSummary[]>(chatKeys.list(), (old = []) => [
        created,
        ...old,
      ]);
    },
  });
}
