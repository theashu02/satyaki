import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type {
  McpToolCallEvent,
  WebSearchMode,
  WebSearchResultData,
} from "@satyaki/types";
import { DEFAULT_CONNECTED_APPS } from "@/common/config/apps";
import { INITIAL_DEMO_CONVERSATIONS } from "@/common/config/demoConversations";
import { DEFAULT_GEMS } from "@/common/config/gems";
import { createCompletedWebSearchState } from "@/common/utils/webSearch";
import type {
  GeminiCanvasArtifact,
  GeminiConversation,
  GeminiGem,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiSettings,
  GeminiWebSearchState,
} from "@/common/types";
import {
  rewriteResponseContent,
  type ResponseRewriteStyle,
} from "@/common/utils/text";
import {
  cancelPendingWebSearch,
  failPendingMcpToolCalls,
  mergeWebSearchStatus,
  upsertMcpToolCallEntry,
} from "../streamHelpers";
import {
  materializeConversation,
  normalizeConversations,
  removeConversationById,
  removeConversationsByIds,
} from "./adapters";
import type { ConversationsState } from "./types";

const DEMO_CONVERSATION_IDS = new Set(
  INITIAL_DEMO_CONVERSATIONS.map((conv) => conv.id),
);

const initialNormalized = normalizeConversations(INITIAL_DEMO_CONVERSATIONS);

export const initialConversationsState: ConversationsState = {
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

const conversationsSlice = createSlice({
  name: "conversations",
  initialState: initialConversationsState,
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
    syncConversationUIMessages(
      state,
      action: PayloadAction<{
        conversationId: string;
        messages: GeminiMessage[];
        updatedAt?: number;
      }>,
    ) {
      const conv = state.byId[action.payload.conversationId];
      if (!conv) return;
      const incomingIds = new Set(action.payload.messages.map((m) => m.id));
      for (const existingId of conv.messageIds) {
        if (!incomingIds.has(existingId)) {
          delete state.messagesById[existingId];
        }
      }
      const nextIds: string[] = [];
      for (const incoming of action.payload.messages) {
        const prev = state.messagesById[incoming.id];
        state.messagesById[incoming.id] = prev
          ? {
              ...prev,
              ...incoming,
              parts: incoming.parts ?? prev.parts,
              createdAt: prev.createdAt,
              modelId: incoming.modelId ?? prev.modelId,
              composerMode: incoming.composerMode ?? prev.composerMode,
              toolId: incoming.toolId !== undefined ? incoming.toolId : prev.toolId,
              singleModelId: incoming.singleModelId ?? prev.singleModelId,
              attachments: incoming.attachments ?? prev.attachments,
              feedback: incoming.feedback !== undefined ? incoming.feedback : prev.feedback,
              canvasArtifact: incoming.canvasArtifact ?? prev.canvasArtifact,
              documentArtifacts: incoming.documentArtifacts ?? prev.documentArtifacts,
              thinkingSummary: incoming.thinkingSummary ?? prev.thinkingSummary,
              thinkingDurationSec:
                incoming.thinkingDurationSec ?? prev.thinkingDurationSec,
            }
          : incoming;
        nextIds.push(incoming.id);
      }
      conv.messageIds = nextIds;
      if (action.payload.updatedAt !== undefined) {
        conv.updatedAt = action.payload.updatedAt;
      }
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
      upsertMcpToolCallEntry(list, action.payload.event);
      msg.mcpToolCalls = list;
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
      msg.webSearch = mergeWebSearchStatus(msg.webSearch, action.payload);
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
      msg.webSearch = createCompletedWebSearchState(data);
    },
    stopAllStreamingMessages(state) {
      for (const msgId in state.messagesById) {
        const msg = state.messagesById[msgId];
        if (!msg) continue;
        if (msg.isStreaming) {
          msg.isStreaming = false;
        }
        cancelPendingWebSearch(msg.webSearch);
        if (
          msg.generatedImage &&
          (msg.generatedImage.stage === "refining" ||
            msg.generatedImage.stage === "generating" ||
            msg.generatedImage.stage === "uploading")
        ) {
          msg.generatedImage.stage = "error";
          msg.generatedImage.error = "Generation cancelled.";
        }
        failPendingMcpToolCalls(msg.mcpToolCalls, "Cancelled.");
      }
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
      const removedIds = conv.messageIds.slice(
        action.payload.truncateFromIndex,
      );
      for (const removedId of removedIds) {
        delete state.messagesById[removedId];
      }
      const nextIds = conv.messageIds.slice(
        0,
        action.payload.truncateFromIndex,
      );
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
      const toRemove = new Set<string>();
      for (const id of state.order) {
        const conv = state.byId[id];
        if (conv?.isTemporary && conv.id !== keepId) {
          toRemove.add(id);
        }
      }
      removeConversationsByIds(state, toRemove);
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

export const conversationsSliceReducer = conversationsSlice.reducer;

export const {
  addGem,
  appendAssistantDelta,
  appendConversationTurn,
  clearAllConversations,
  deleteConversation,
  hydrateWorkspaceData,
  prependConversation,
  pruneTemporaryConversations,
  renameConversation,
  replaceHistoryFromIndex,
  resetAssistantMessageForRegenerate,
  rewriteAssistantMessageContent,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  setCustomInstructions,
  stopAllStreamingMessages,
  syncCanvasArtifactContent,
  syncConversationUIMessages,
  toggleConnectedApp,
  toggleMessageFeedback,
  togglePinConversation,
  upsertAssistantMcpToolCall,
} = conversationsSlice.actions;
