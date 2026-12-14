import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  DEFAULT_CONNECTED_APPS,
  DEFAULT_GEMS,
  INITIAL_DEMO_CONVERSATIONS,
} from "@/lib/gemini/constants";
import {
  rewriteResponseContent,
  type ResponseRewriteStyle,
} from "@/lib/gemini/textTransform";
import type {
  DocumentArtifactRefEvent,
  DocumentToolStatusEvent,
  ImageStreamEvent,
  McpToolCallEvent,
  WebSearchMode,
  WebSearchResultData,
} from "@satyaki/types";
import type {
  GeminiCanvasArtifact,
  GeminiConversation,
  GeminiGem,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiSettings,
  GeminiWebSearchState,
} from "@/types/gemini";

export interface ConversationRecord {
  id: string;
  title: string;
  updatedAt: number;
  pinned: boolean;
  isTemporary: boolean;
  isTask?: boolean;
  gemId: string | null;
  messageIds: string[];
}

export interface ConversationsState {
  order: string[];
  byId: Record<string, ConversationRecord>;
  messagesById: Record<string, GeminiMessage>;
  gems: GeminiGem[];
  settings: GeminiSettings;
  hydrated: boolean;
}

const DEMO_CONVERSATION_IDS = new Set(
  INITIAL_DEMO_CONVERSATIONS.map((conv) => conv.id),
);

function normalizeConversations(conversations: GeminiConversation[]): {
  order: string[];
  byId: Record<string, ConversationRecord>;
  messagesById: Record<string, GeminiMessage>;
} {
  const order: string[] = [];
  const byId: Record<string, ConversationRecord> = {};
  const messagesById: Record<string, GeminiMessage> = {};

  for (const conv of conversations) {
    if (byId[conv.id]) continue;
    order.push(conv.id);
    const messageIds: string[] = [];
    for (const msg of conv.messages) {
      messageIds.push(msg.id);
      messagesById[msg.id] = msg;
    }
    byId[conv.id] = {
      id: conv.id,
      title: conv.title,
      updatedAt: conv.updatedAt,
      pinned: conv.pinned,
      isTemporary: conv.isTemporary,
      isTask: conv.isTask,
      gemId: conv.gemId,
      messageIds,
    };
  }

  return { order, byId, messagesById };
}

export function materializeConversation(
  record: ConversationRecord,
  messagesById: Record<string, GeminiMessage>,
): GeminiConversation {
  const messages: GeminiMessage[] = [];
  for (const id of record.messageIds) {
    const msg = messagesById[id];
    if (msg) messages.push(msg);
  }
  return {
    id: record.id,
    title: record.title,
    updatedAt: record.updatedAt,
    pinned: record.pinned,
    isTemporary: record.isTemporary,
    isTask: record.isTask,
    gemId: record.gemId,
    messages,
  };
}

export function materializeConversations(
  state: Pick<ConversationsState, "order" | "byId" | "messagesById">,
): GeminiConversation[] {
  const result: GeminiConversation[] = [];
  for (const id of state.order) {
    const record = state.byId[id];
    if (record) {
      result.push(materializeConversation(record, state.messagesById));
    }
  }
  return result;
}

const initialNormalized = normalizeConversations(INITIAL_DEMO_CONVERSATIONS);

const initialState: ConversationsState = {
  order: initialNormalized.order,
  byId: initialNormalized.byId,
  messagesById: initialNormalized.messagesById,
  gems: [...DEFAULT_GEMS],
  settings: {
    customInstructions: "",
    connectedApps: [...DEFAULT_CONNECTED_APPS],
  },
  hydrated: false,
};

function removeConversationById(state: ConversationsState, id: string): void {
  const record = state.byId[id];
  if (!record) return;
  for (const msgId of record.messageIds) {
    delete state.messagesById[msgId];
  }
  delete state.byId[id];
  state.order = state.order.filter((existingId) => existingId !== id);
}

const conversationsSlice = createSlice({
  name: "conversations",
  initialState,
  reducers: {
    hydrateWorkspaceData(
      state,
      action: PayloadAction<{
        conversations?: GeminiConversation[];
        gems?: GeminiGem[];
        settings?: GeminiSettings;
      }>,
    ) {
      if (state.hydrated) return;
      if (action.payload.conversations) {
        const persistedIds = new Set(
          action.payload.conversations.map((conv) => conv.id),
        );
        const unsavedInMemory: GeminiConversation[] = [];
        for (const id of state.order) {
          if (!persistedIds.has(id) && !DEMO_CONVERSATION_IDS.has(id)) {
            const record = state.byId[id];
            if (record) {
              unsavedInMemory.push(
                materializeConversation(record, state.messagesById),
              );
            }
          }
        }
        const merged = normalizeConversations([
          ...unsavedInMemory,
          ...action.payload.conversations,
        ]);
        state.order = merged.order;
        state.byId = merged.byId;
        state.messagesById = merged.messagesById;
      }
      if (action.payload.gems) {
        state.gems = action.payload.gems;
      }
      if (action.payload.settings) {
        state.settings = action.payload.settings;
      }
      state.hydrated = true;
    },
    prependConversation(state, action: PayloadAction<GeminiConversation>) {
      const conv = action.payload;
      const messageIds: string[] = [];
      for (const msg of conv.messages) {
        messageIds.push(msg.id);
        state.messagesById[msg.id] = msg;
      }
      state.byId[conv.id] = {
        id: conv.id,
        title: conv.title,
        updatedAt: conv.updatedAt,
        pinned: conv.pinned,
        isTemporary: conv.isTemporary,
        isTask: conv.isTask,
        gemId: conv.gemId,
        messageIds,
      };
      state.order = [
        conv.id,
        ...state.order.filter((existingId) => existingId !== conv.id),
      ];
    },
    appendConversationTurn(
      state,
      action: PayloadAction<{
        conversationId: string;
        messages: GeminiMessage[];
        updatedAt: number;
      }>,
    ) {
      const conv = state.byId[action.payload.conversationId];
      if (!conv) return;
      conv.updatedAt = action.payload.updatedAt;
      for (const msg of action.payload.messages) {
        state.messagesById[msg.id] = msg;
        conv.messageIds.push(msg.id);
      }
    },
    appendAssistantDelta(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        delta: string;
      }>,
    ) {
      // O(1) keyed update: touches ONLY messagesById[messageId]; order & byId keep stable references.
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      msg.content += action.payload.delta;
    },
    finalizeAssistantMessage(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        finalContent?: string;
      }>,
    ) {
      const conv = state.byId[action.payload.conversationId];
      const msg = state.messagesById[action.payload.messageId];
      if (!conv || !msg) return;
      if (action.payload.finalContent !== undefined) {
        msg.content = action.payload.finalContent;
      }
      if (
        msg.webSearch &&
        (msg.webSearch.status === "preparing" ||
          msg.webSearch.status === "searching")
      ) {
        msg.webSearch.status = "cancelled";
      }
      if (msg.mcpToolCalls) {
        for (const call of msg.mcpToolCalls) {
          if (call.status === "calling") {
            call.status = "error";
            call.error = "Cancelled before completion.";
          }
        }
      }
      if (
        msg.documentStatus &&
        msg.documentStatus.status !== "ready" &&
        msg.documentStatus.status !== "failed"
      ) {
        msg.documentStatus = null;
      }
      msg.isStreaming = false;
      conv.updatedAt = Date.now();
    },
    upsertAssistantMcpToolCall(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        event: McpToolCallEvent;
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      const list = msg.mcpToolCalls ?? [];
      const existingIndex = list.findIndex(
        (item) => item.callId === action.payload.event.callId,
      );
      if (existingIndex >= 0) {
        list[existingIndex] = action.payload.event;
      } else {
        list.push(action.payload.event);
      }
      msg.mcpToolCalls = list;
    },
    setAssistantDocumentStatus(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        event: DocumentToolStatusEvent;
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      msg.documentStatus = action.payload.event;
    },
    upsertAssistantDocumentArtifact(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        artifact: DocumentArtifactRefEvent;
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      const list = msg.documentArtifacts ?? [];
      const existingIndex = list.findIndex(
        (item) => item.documentId === action.payload.artifact.documentId,
      );
      if (existingIndex >= 0) {
        list[existingIndex] = action.payload.artifact;
      } else {
        list.push(action.payload.artifact);
      }
      msg.documentArtifacts = list;
    },
    setAssistantWebSearchStatus(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        status: GeminiWebSearchState["status"];
        queries?: string[];
        provider?: string;
        mode?: WebSearchMode;
        error?: string;
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      const current = msg.webSearch ?? {
        status: action.payload.status,
        queries: [],
        sources: [],
        truncated: false,
      };
      msg.webSearch = {
        ...current,
        status: action.payload.status,
        queries: action.payload.queries ?? current.queries,
        ...(action.payload.provider !== undefined
          ? { provider: action.payload.provider }
          : {}),
        ...(action.payload.mode !== undefined
          ? { mode: action.payload.mode }
          : {}),
        ...(action.payload.error !== undefined
          ? { error: action.payload.error }
          : {}),
      };
      if (action.payload.status === "error") {
        msg.isStreaming = false;
      }
    },
    setAssistantWebSearchResults(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        data: WebSearchResultData;
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      const { data } = action.payload;
      const hasResults =
        data.sources.length > 0 || Boolean(data.answer?.trim());
      msg.webSearch = {
        status: hasResults ? "done" : "empty",
        queries: data.queries,
        sources: data.sources,
        truncated: data.truncated,
        ...(data.answer !== undefined ? { answer: data.answer } : {}),
        ...(data.provider !== undefined ? { provider: data.provider } : {}),
        ...(data.mode !== undefined ? { mode: data.mode } : {}),
      };
    },
    stopAllStreamingMessages(state) {
      for (const msg of Object.values(state.messagesById)) {
        if (msg.isStreaming) {
          msg.isStreaming = false;
        }
        if (
          msg.webSearch &&
          (msg.webSearch.status === "preparing" ||
            msg.webSearch.status === "searching")
        ) {
          msg.webSearch = {
            ...msg.webSearch,
            status: "cancelled",
          };
        }
        if (
          msg.generatedImage &&
          (msg.generatedImage.stage === "refining" ||
            msg.generatedImage.stage === "generating" ||
            msg.generatedImage.stage === "uploading")
        ) {
          msg.generatedImage = {
            ...msg.generatedImage,
            stage: "error",
            error: "Generation cancelled.",
          };
        }
        if (msg.mcpToolCalls) {
          msg.mcpToolCalls = msg.mcpToolCalls.map((call) =>
            call.status === "calling"
              ? { ...call, status: "error", error: "Cancelled." }
              : call,
          );
        }
        if (
          msg.documentStatus &&
          msg.documentStatus.status !== "ready" &&
          msg.documentStatus.status !== "failed"
        ) {
          msg.documentStatus = null;
        }
      }
    },
    applyAssistantImageEvent(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        event: ImageStreamEvent;
        updatedAt: number;
      }>,
    ) {
      const conv = state.byId[action.payload.conversationId];
      const msg = state.messagesById[action.payload.messageId];
      if (!conv || !msg) return;

      const { event, updatedAt } = action.payload;
      const base: GeminiGeneratedImage = msg.generatedImage ?? {
        id: msg.id,
        originalPrompt: "",
        refinedPrompt: null,
        stage: "refining",
        imageUrl: null,
        key: null,
        error: null,
      };

      switch (event.stage) {
        case "refining":
          msg.generatedImage = {
            ...base,
            id: event.id,
            stage: "refining",
            error: null,
          };
          msg.isStreaming = true;
          break;
        case "generating":
          msg.generatedImage = {
            ...base,
            id: event.id,
            stage: "generating",
            refinedPrompt: event.refinedPrompt,
            error: null,
          };
          msg.isStreaming = true;
          break;
        case "uploading":
          msg.generatedImage = {
            ...base,
            id: event.id,
            stage: "uploading",
          };
          msg.isStreaming = true;
          break;
        case "complete":
          msg.generatedImage = {
            ...base,
            id: event.id,
            originalPrompt: base.originalPrompt || event.originalPrompt,
            refinedPrompt: event.refinedPrompt,
            stage: "complete",
            imageUrl: event.imageUrl,
            key: event.key,
            error: null,
          };
          msg.isStreaming = false;
          break;
        case "error":
          msg.generatedImage = {
            ...base,
            id: event.id,
            stage: "error",
            error: event.message,
          };
          msg.isStreaming = false;
          break;
      }

      if (event.stage === "complete" || event.stage === "error") {
        conv.updatedAt = updatedAt;
      }
    },
    setAssistantImageError(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        message: string;
        onlyIfPending?: boolean;
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg?.generatedImage) return;
      if (
        action.payload.onlyIfPending &&
        (msg.generatedImage.stage === "complete" ||
          msg.generatedImage.stage === "error")
      ) {
        return;
      }
      msg.generatedImage = {
        ...msg.generatedImage,
        stage: "error",
        error: action.payload.message,
      };
      msg.isStreaming = false;
    },
    replaceHistoryFromIndex(
      state,
      action: PayloadAction<{
        conversationId: string;
        truncateFromIndex: number;
        replacementMessages: GeminiMessage[];
        updatedAt: number;
      }>,
    ) {
      const conv = state.byId[action.payload.conversationId];
      if (!conv) return;
      const removedIds = conv.messageIds.slice(action.payload.truncateFromIndex);
      for (const removedId of removedIds) {
        delete state.messagesById[removedId];
      }
      const nextIds = conv.messageIds.slice(0, action.payload.truncateFromIndex);
      for (const msg of action.payload.replacementMessages) {
        state.messagesById[msg.id] = msg;
        nextIds.push(msg.id);
      }
      conv.messageIds = nextIds;
      conv.updatedAt = action.payload.updatedAt;
    },
    resetAssistantMessageForRegenerate(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        singleModelId?: string;
        generatedImage?: GeminiGeneratedImage;
        webSearch?: GeminiWebSearchState;
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      msg.content = "";
      msg.isStreaming = true;
      msg.feedback = null;
      msg.generatedImage = action.payload.generatedImage;
      msg.webSearch = action.payload.webSearch;
      msg.mcpToolCalls = undefined;
      msg.documentStatus = null;
      msg.documentArtifacts = undefined;
      msg.singleModelId = action.payload.singleModelId;
    },
    rewriteAssistantMessageContent(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        style: ResponseRewriteStyle;
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      msg.content = rewriteResponseContent(msg.content, action.payload.style);
    },
    toggleMessageFeedback(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        feedback: "up" | "down";
      }>,
    ) {
      const msg = state.messagesById[action.payload.messageId];
      if (!msg) return;
      msg.feedback =
        msg.feedback === action.payload.feedback
          ? null
          : action.payload.feedback;
    },
    syncCanvasArtifactContent(
      state,
      action: PayloadAction<{
        conversationId: string;
        artifact: GeminiCanvasArtifact;
      }>,
    ) {
      const conv = state.byId[action.payload.conversationId];
      if (!conv) return;
      for (const msgId of conv.messageIds) {
        const msg = state.messagesById[msgId];
        if (msg?.canvasArtifact?.id === action.payload.artifact.id) {
          msg.canvasArtifact = action.payload.artifact;
        }
      }
    },
    togglePinConversation(state, action: PayloadAction<string>) {
      const conv = state.byId[action.payload];
      if (conv) {
        conv.pinned = !conv.pinned;
      }
    },
    renameConversation(
      state,
      action: PayloadAction<{ id: string; title: string }>,
    ) {
      const conv = state.byId[action.payload.id];
      if (conv) {
        conv.title = action.payload.title;
      }
    },
    deleteConversation(state, action: PayloadAction<string>) {
      removeConversationById(state, action.payload);
    },
    pruneTemporaryConversations(
      state,
      action: PayloadAction<string | null | undefined>,
    ) {
      const keepId = action.payload ?? null;
      const toRemove: string[] = [];
      for (const id of state.order) {
        const conv = state.byId[id];
        if (conv?.isTemporary && conv.id !== keepId) {
          toRemove.push(id);
        }
      }
      for (const id of toRemove) {
        removeConversationById(state, id);
      }
    },
    clearAllConversations(state) {
      state.order = [];
      state.byId = {};
      state.messagesById = {};
    },
    addGem(state, action: PayloadAction<GeminiGem>) {
      state.gems.unshift(action.payload);
    },
    setCustomInstructions(state, action: PayloadAction<string>) {
      state.settings.customInstructions = action.payload;
    },
    toggleConnectedApp(state, action: PayloadAction<string>) {
      const app = state.settings.connectedApps.find(
        (item) => item.id === action.payload,
      );
      if (app) {
        app.enabled = !app.enabled;
      }
    },
  },
});

export const {
  addGem,
  appendAssistantDelta,
  appendConversationTurn,
  applyAssistantImageEvent,
  clearAllConversations,
  deleteConversation,
  finalizeAssistantMessage,
  hydrateWorkspaceData,
  prependConversation,
  pruneTemporaryConversations,
  renameConversation,
  replaceHistoryFromIndex,
  resetAssistantMessageForRegenerate,
  rewriteAssistantMessageContent,
  setAssistantDocumentStatus,
  setAssistantImageError,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  setCustomInstructions,
  stopAllStreamingMessages,
  syncCanvasArtifactContent,
  toggleConnectedApp,
  toggleMessageFeedback,
  togglePinConversation,
  upsertAssistantDocumentArtifact,
  upsertAssistantMcpToolCall,
} = conversationsSlice.actions;

export default function conversationsReducer(
  state: ConversationsState | undefined,
  action: Parameters<typeof conversationsSlice.reducer>[1],
): ConversationsState {
  if (
    state &&
    (!Array.isArray(state.order) || !state.byId || !state.messagesById)
  ) {
    const legacy = state as unknown as {
      items?: GeminiConversation[];
      gems?: GeminiGem[];
      settings?: GeminiSettings;
      hydrated?: boolean;
    };
    const migrated = normalizeConversations(
      Array.isArray(legacy.items) ? legacy.items : INITIAL_DEMO_CONVERSATIONS,
    );
    return conversationsSlice.reducer(
      {
        order: migrated.order,
        byId: migrated.byId,
        messagesById: migrated.messagesById,
        gems: Array.isArray(legacy.gems) ? legacy.gems : [...DEFAULT_GEMS],
        settings: legacy.settings ?? initialState.settings,
        hydrated: Boolean(legacy.hydrated),
      },
      action,
    );
  }
  return conversationsSlice.reducer(state, action);
}
