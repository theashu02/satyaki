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
  ImageStreamEvent,
  WebSearchMode,
  WebSearchResultData,
} from "@satyaki/types";
import type {
  ArenaTurnSnapshot,
  GeminiCanvasArtifact,
  GeminiConversation,
  GeminiGem,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiSettings,
  GeminiWebSearchState,
} from "@/types/gemini";

export interface ConversationsState {
  items: GeminiConversation[];
  gems: GeminiGem[];
  settings: GeminiSettings;
  hydrated: boolean;
}

const initialState: ConversationsState = {
  items: INITIAL_DEMO_CONVERSATIONS,
  gems: [...DEFAULT_GEMS],
  settings: {
    customInstructions: "",
    connectedApps: [...DEFAULT_CONNECTED_APPS],
  },
  hydrated: false,
};

function findConversation(
  state: ConversationsState,
  conversationId: string,
): GeminiConversation | undefined {
  return state.items.find((conv) => conv.id === conversationId);
}

function findMessage(
  state: ConversationsState,
  conversationId: string,
  messageId: string,
): GeminiMessage | undefined {
  return findConversation(state, conversationId)?.messages.find(
    (msg) => msg.id === messageId,
  );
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
        const unsavedInMemory = state.items.filter(
          (conv) =>
            !persistedIds.has(conv.id) &&
            !INITIAL_DEMO_CONVERSATIONS.some((demo) => demo.id === conv.id),
        );
        state.items = [...unsavedInMemory, ...action.payload.conversations];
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
      state.items.unshift(action.payload);
    },
    appendConversationTurn(
      state,
      action: PayloadAction<{
        conversationId: string;
        messages: GeminiMessage[];
        updatedAt: number;
      }>,
    ) {
      const conv = findConversation(state, action.payload.conversationId);
      if (!conv) return;
      conv.updatedAt = action.payload.updatedAt;
      conv.messages.push(...action.payload.messages);
    },
    appendAssistantDelta(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        delta: string;
      }>,
    ) {
      const msg = findMessage(
        state,
        action.payload.conversationId,
        action.payload.messageId,
      );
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
      const conv = findConversation(state, action.payload.conversationId);
      const msg = conv?.messages.find((m) => m.id === action.payload.messageId);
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
      msg.isStreaming = false;
      conv.updatedAt = Date.now();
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
      const msg = findMessage(
        state,
        action.payload.conversationId,
        action.payload.messageId,
      );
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
      const msg = findMessage(
        state,
        action.payload.conversationId,
        action.payload.messageId,
      );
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
      for (const conv of state.items) {
        for (const msg of conv.messages) {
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
      const conv = findConversation(state, action.payload.conversationId);
      const msg = conv?.messages.find((m) => m.id === action.payload.messageId);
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
      const msg = findMessage(
        state,
        action.payload.conversationId,
        action.payload.messageId,
      );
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
      const conv = findConversation(state, action.payload.conversationId);
      if (!conv) return;
      conv.updatedAt = action.payload.updatedAt;
      conv.messages = [
        ...conv.messages.slice(0, action.payload.truncateFromIndex),
        ...action.payload.replacementMessages,
      ];
    },
    resetAssistantMessageForRegenerate(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        isArena?: boolean;
        singleModelId?: string;
        generatedImage?: GeminiGeneratedImage;
        webSearch?: GeminiWebSearchState;
      }>,
    ) {
      const msg = findMessage(
        state,
        action.payload.conversationId,
        action.payload.messageId,
      );
      if (!msg) return;
      msg.content = "";
      msg.isStreaming = true;
      msg.feedback = null;
      msg.arenaSnapshot = undefined;
      msg.generatedImage = action.payload.generatedImage;
      msg.webSearch = action.payload.webSearch;
      if (action.payload.isArena !== undefined) {
        msg.isArena = action.payload.isArena;
      }
      msg.singleModelId = action.payload.singleModelId;
    },
    saveArenaTurnSnapshot(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        snapshot: ArenaTurnSnapshot;
        winningContent: string;
      }>,
    ) {
      const conv = findConversation(state, action.payload.conversationId);
      const msg = conv?.messages.find((m) => m.id === action.payload.messageId);
      if (!conv || !msg) return;
      msg.isArena = true;
      msg.arenaSnapshot = action.payload.snapshot;
      msg.content = action.payload.winningContent;
      msg.isStreaming = false;
      conv.updatedAt = Date.now();
    },
    rewriteAssistantMessageContent(
      state,
      action: PayloadAction<{
        conversationId: string;
        messageId: string;
        style: ResponseRewriteStyle;
      }>,
    ) {
      const msg = findMessage(
        state,
        action.payload.conversationId,
        action.payload.messageId,
      );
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
      const msg = findMessage(
        state,
        action.payload.conversationId,
        action.payload.messageId,
      );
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
      const conv = findConversation(state, action.payload.conversationId);
      if (!conv) return;
      for (const msg of conv.messages) {
        if (msg.canvasArtifact?.id === action.payload.artifact.id) {
          msg.canvasArtifact = action.payload.artifact;
        }
      }
    },
    togglePinConversation(state, action: PayloadAction<string>) {
      const conv = findConversation(state, action.payload);
      if (conv) {
        conv.pinned = !conv.pinned;
      }
    },
    renameConversation(
      state,
      action: PayloadAction<{ id: string; title: string }>,
    ) {
      const conv = findConversation(state, action.payload.id);
      if (conv) {
        conv.title = action.payload.title;
      }
    },
    deleteConversation(state, action: PayloadAction<string>) {
      state.items = state.items.filter((conv) => conv.id !== action.payload);
    },
    pruneTemporaryConversations(
      state,
      action: PayloadAction<string | null | undefined>,
    ) {
      const keepId = action.payload ?? null;
      state.items = state.items.filter(
        (conv) => !conv.isTemporary || conv.id === keepId,
      );
    },
    clearAllConversations(state) {
      state.items = [];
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
  saveArenaTurnSnapshot,
  setAssistantImageError,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  setCustomInstructions,
  stopAllStreamingMessages,
  syncCanvasArtifactContent,
  toggleConnectedApp,
  toggleMessageFeedback,
  togglePinConversation,
} = conversationsSlice.actions;

export default conversationsSlice.reducer;
