"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_CONNECTED_APPS,
  DEFAULT_GEMS,
  INITIAL_DEMO_CONVERSATIONS,
} from "@/lib/gemini/constants";
import {
  buildGeminiResponse,
  deriveConversationTitle,
  rewriteResponseContent,
  type ResponseRewriteStyle,
} from "@/lib/gemini/response-engine";
import type {
  GeminiAttachment,
  GeminiCanvasArtifact,
  GeminiComposerMode,
  GeminiConversation,
  GeminiGem,
  GeminiMessage,
  GeminiModelId,
  GeminiSettings,
  GeminiToolId,
  GeminiViewMode,
} from "@/types/gemini";

const STORAGE_KEY_CONVERSATIONS = "satyaki.gemini.conversations.v1";
const STORAGE_KEY_GEMS = "satyaki.gemini.gems.v1";
const STORAGE_KEY_SETTINGS = "satyaki.gemini.settings.v1";

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function readStoredJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Cancels cleanly on abort without leaving lingering listeners on AbortSignal.
 */
function waitCancelable(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function scheduleIdleWrite(task: () => void): () => void {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === "function") {
    const idleId = win.requestIdleCallback(task, { timeout: 600 });
    return () => win.cancelIdleCallback?.(idleId);
  }
  const timerId = window.setTimeout(task, 180);
  return () => window.clearTimeout(timerId);
}

function serializeConversationsForStorage(
  conversations: GeminiConversation[],
): GeminiConversation[] {
  return conversations
    .filter((conv) => !conv.isTemporary)
    .map((conv) => ({
      ...conv,
      messages: conv.messages.map((msg) => ({
        ...msg,
        isStreaming: false,
        attachments: msg.attachments?.map((att) => ({
          id: att.id,
          name: att.name,
          size: att.size,
          mimeType: att.mimeType,
        })),
      })),
    }));
}

export function useGeminiWorkspace() {
  const [conversations, setConversations] = useState<GeminiConversation[]>(
    INITIAL_DEMO_CONVERSATIONS,
  );
  const [gems, setGems] = useState<GeminiGem[]>([...DEFAULT_GEMS]);
  const [settings, setSettings] = useState<GeminiSettings>({
    customInstructions: "",
    connectedApps: [...DEFAULT_CONNECTED_APPS],
  });
  const [hydrated, setHydrated] = useState(false);

  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [activeView, setActiveView] = useState<GeminiViewMode>("chat");
  const [activeGemId, setActiveGemId] = useState<string | null>(null);
  const [isTemporaryMode, setIsTemporaryMode] = useState(false);

  const [selectedModel, setSelectedModel] = useState<GeminiModelId>("neon");
  const [composerMode, setComposerMode] = useState<GeminiComposerMode>("chat");
  const [activeTool, setActiveTool] = useState<GeminiToolId | null>(null);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<GeminiAttachment[]>([]);

  const [activeCanvas, setActiveCanvas] = useState<GeminiCanvasArtifact | null>(
    null,
  );
  const [isCanvasOpen, setIsCanvasOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);

  const streamAbortRef = useRef<AbortController | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  // Non-blocking hydration from localStorage after mount
  useEffect(() => {
    const cancel = scheduleIdleWrite(() => {
      const savedConvs = readStoredJson<GeminiConversation[]>(
        STORAGE_KEY_CONVERSATIONS,
      );
      const savedGems = readStoredJson<GeminiGem[]>(STORAGE_KEY_GEMS);
      const savedSettings =
        readStoredJson<GeminiSettings>(STORAGE_KEY_SETTINGS);

      if (savedConvs && Array.isArray(savedConvs)) {
        setConversations(savedConvs);
      }
      if (savedGems && Array.isArray(savedGems)) {
        setGems(savedGems);
      }
      if (savedSettings) {
        setSettings(savedSettings);
      }
      setHydrated(true);
    });

    return cancel;
  }, []);

  // Debounced non-blocking persistence (skipped mid-stream to avoid main-thread JSON churn)
  useEffect(() => {
    if (!hydrated || isStreaming) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          STORAGE_KEY_CONVERSATIONS,
          JSON.stringify(serializeConversationsForStorage(conversations)),
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [conversations, hydrated, isStreaming]);

  useEffect(() => {
    if (!hydrated) return;
    return scheduleIdleWrite(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY_GEMS, JSON.stringify(gems));
      } catch {
        // Ignore storage quota errors
      }
    });
  }, [gems, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    return scheduleIdleWrite(() => {
      try {
        window.localStorage.setItem(
          STORAGE_KEY_SETTINGS,
          JSON.stringify(settings),
        );
      } catch {
        // Ignore storage quota errors
      }
    });
  }, [settings, hydrated]);

  // Guaranteed cleanup of active streams & object URLs on unmount
  useEffect(() => {
    const trackedUrls = objectUrlsRef.current;
    return () => {
      streamAbortRef.current?.abort();
      streamAbortRef.current = null;
      for (const url of trackedUrls) {
        URL.revokeObjectURL(url);
      }
      trackedUrls.clear();
    };
  }, []);

  const activeConversation = useMemo(
    () =>
      activeConversationId
        ? conversations.find((conv) => conv.id === activeConversationId) ?? null
        : null,
    [activeConversationId, conversations],
  );

  const activeGem = useMemo(() => {
    const gemId = activeConversation?.gemId ?? activeGemId;
    return gemId ? gems.find((gem) => gem.id === gemId) ?? null : null;
  }, [activeConversation?.gemId, activeGemId, gems]);

  const stopStreaming = useCallback(() => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setIsStreaming(false);
    setConversations((prev) =>
      prev.map((conv) =>
        conv.messages.some((msg) => msg.isStreaming)
          ? {
              ...conv,
              messages: conv.messages.map((msg) =>
                msg.isStreaming ? { ...msg, isStreaming: false } : msg,
              ),
            }
          : conv,
      ),
    );
  }, []);

  const streamAssistantIntoConversation = useCallback(
    async (params: {
      conversationId: string;
      assistantMessageId: string;
      prompt: string;
      modelId: GeminiModelId;
      composerMode?: GeminiComposerMode;
      toolId: GeminiToolId | null;
      attachments?: GeminiAttachment[];
      gem?: GeminiGem | null;
    }) => {
      streamAbortRef.current?.abort();
      const controller = new AbortController();
      streamAbortRef.current = controller;
      setIsStreaming(true);

      const generated = buildGeminiResponse({
        prompt: params.prompt,
        modelId: params.modelId,
        composerMode: params.composerMode,
        toolId: params.toolId,
        attachments: params.attachments,
        gem: params.gem,
        customInstructions: settings.customInstructions,
      });

      const initialDelay =
        params.modelId === "pro"
          ? 280
          : params.modelId === "thinking"
            ? 220
            : 110;

      if (!(await waitCancelable(initialDelay, controller.signal))) {
        return;
      }

      if (generated.canvasArtifact) {
        setActiveCanvas(generated.canvasArtifact);
        setIsCanvasOpen(true);
      }

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id !== params.conversationId
            ? conv
            : {
                ...conv,
                messages: conv.messages.map((msg) =>
                  msg.id !== params.assistantMessageId
                    ? msg
                    : {
                        ...msg,
                        thinkingSummary: generated.thinkingSummary,
                        thinkingDurationSec: generated.thinkingDurationSec,
                        canvasArtifact: generated.canvasArtifact,
                        generatedVisual: generated.generatedVisual,
                      },
                ),
              },
        ),
      );

      const tokens = generated.content.split(/(\s+)/);
      let cursor = 0;

      while (cursor < tokens.length && !controller.signal.aborted) {
        const step = Math.min(cursor + 4, tokens.length);
        const partial = tokens.slice(0, step).join("");
        cursor = step;

        setConversations((prev) =>
          prev.map((conv) =>
            conv.id !== params.conversationId
              ? conv
              : {
                  ...conv,
                  updatedAt: Date.now(),
                  messages: conv.messages.map((msg) =>
                    msg.id !== params.assistantMessageId
                      ? msg
                      : { ...msg, content: partial },
                  ),
                },
          ),
        );

        if (!(await waitCancelable(24, controller.signal))) {
          break;
        }
      }

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id !== params.conversationId
            ? conv
            : {
                ...conv,
                messages: conv.messages.map((msg) =>
                  msg.id !== params.assistantMessageId
                    ? msg
                    : {
                        ...msg,
                        content: controller.signal.aborted
                          ? msg.content
                          : generated.content,
                        isStreaming: false,
                      },
                ),
              },
        ),
      );

      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
        setIsStreaming(false);
      }
    },
    [settings.customInstructions],
  );

  const sendPrompt = useCallback(
    (overridePrompt?: string, overrideTool?: GeminiToolId | null) => {
      const promptText = (overridePrompt ?? draft).trim();
      const toolUsed = overrideTool !== undefined ? overrideTool : activeTool;

      if (!promptText && attachments.length === 0) return;

      const userMessage: GeminiMessage = {
        id: createId("msg"),
        role: "user",
        content: promptText || `Attached ${attachments.length} file(s)`,
        createdAt: Date.now(),
        modelId: selectedModel,
        composerMode,
        toolId: toolUsed,
        attachments: attachments.length > 0 ? [...attachments] : undefined,
      };

      const assistantMessage: GeminiMessage = {
        id: createId("msg"),
        role: "assistant",
        content: "",
        createdAt: Date.now() + 1,
        modelId: selectedModel,
        composerMode,
        toolId: toolUsed,
        isStreaming: true,
      };

      let targetConvId = activeConversationId;

      if (!targetConvId) {
        targetConvId = createId("conv");
        const newConv: GeminiConversation = {
          id: targetConvId,
          title: isTemporaryMode
            ? "Temporary chat"
            : deriveConversationTitle(userMessage.content),
          updatedAt: Date.now(),
          pinned: false,
          isTemporary: isTemporaryMode,
          isTask: composerMode === "task",
          gemId: activeGemId,
          messages: [userMessage, assistantMessage],
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(targetConvId);
      } else {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id !== targetConvId
              ? conv
              : {
                  ...conv,
                  updatedAt: Date.now(),
                  messages: [...conv.messages, userMessage, assistantMessage],
                },
          ),
        );
      }

      setActiveView("chat");
      if (overridePrompt === undefined) {
        setDraft("");
      }
      setAttachments([]);

      void streamAssistantIntoConversation({
        conversationId: targetConvId,
        assistantMessageId: assistantMessage.id,
        prompt: userMessage.content,
        modelId: selectedModel,
        composerMode,
        toolId: toolUsed,
        attachments: userMessage.attachments,
        gem: activeGem,
      });
    },
    [
      activeConversationId,
      activeGem,
      activeGemId,
      activeTool,
      attachments,
      composerMode,
      draft,
      isTemporaryMode,
      selectedModel,
      streamAssistantIntoConversation,
    ],
  );

  const startNewChat = useCallback(() => {
    stopStreaming();
    setActiveConversationId(null);
    setActiveView("chat");
    setActiveGemId(null);
    setActiveTool(null);
    setDraft("");
    setAttachments([]);
    setIsCanvasOpen(false);
    setActiveCanvas(null);
  }, [stopStreaming]);

  const toggleTemporaryMode = useCallback(() => {
    stopStreaming();
    setActiveConversationId(null);
    setActiveView("chat");
    setActiveGemId(null);
    setIsTemporaryMode((prev) => !prev);
    setIsCanvasOpen(false);
  }, [stopStreaming]);

  const selectConversation = useCallback(
    (id: string) => {
      stopStreaming();
      setActiveConversationId(id);
      setActiveView("chat");
      setIsTemporaryMode(false);

      const target = conversations.find((conv) => conv.id === id);
      const lastArtifact = [...(target?.messages ?? [])]
        .reverse()
        .find((msg) => msg.canvasArtifact)?.canvasArtifact;
      setActiveCanvas(lastArtifact ?? null);
      setIsCanvasOpen(false);
    },
    [conversations, stopStreaming],
  );

  const selectGem = useCallback(
    (gemId: string) => {
      stopStreaming();
      setActiveConversationId(null);
      setActiveGemId(gemId);
      setActiveView("chat");
      setIsTemporaryMode(false);
      setIsCanvasOpen(false);
    },
    [stopStreaming],
  );

  const addAttachments = useCallback((files: FileList | File[]) => {
    const incoming = Array.from(files);
    const created: GeminiAttachment[] = incoming.map((file) => {
      let previewUrl: string | undefined;
      if (file.type.startsWith("image/")) {
        previewUrl = URL.createObjectURL(file);
        objectUrlsRef.current.add(previewUrl);
      }
      return {
        id: createId("att"),
        name: file.name,
        size: file.size,
        mimeType: file.type || "application/octet-stream",
        previewUrl,
      };
    });
    setAttachments((prev) => [...prev, ...created]);
  }, []);

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        objectUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const pinConversation = useCallback((id: string) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === id ? { ...conv, pinned: !conv.pinned } : conv,
      ),
    );
  }, []);

  const renameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) =>
      prev.map((conv) => (conv.id === id ? { ...conv, title } : conv)),
    );
  }, []);

  const deleteConversation = useCallback(
    (id: string) => {
      if (activeConversationId === id) {
        stopStreaming();
        setActiveConversationId(null);
        setIsCanvasOpen(false);
        setActiveCanvas(null);
      }
      setConversations((prev) => prev.filter((conv) => conv.id !== id));
    },
    [activeConversationId, stopStreaming],
  );

  const editUserMessage = useCallback(
    (messageId: string, newContent: string) => {
      if (!activeConversation) return;
      const msgIndex = activeConversation.messages.findIndex(
        (m) => m.id === messageId,
      );
      if (msgIndex === -1) return;

      const originalMsg = activeConversation.messages[msgIndex]!;
      const updatedUserMsg: GeminiMessage = {
        ...originalMsg,
        content: newContent,
        createdAt: Date.now(),
      };
      const assistantMsg: GeminiMessage = {
        id: createId("msg"),
        role: "assistant",
        content: "",
        createdAt: Date.now() + 1,
        modelId: selectedModel,
        composerMode,
        toolId: originalMsg.toolId ?? activeTool,
        isStreaming: true,
      };

      const trimmedHistory = activeConversation.messages.slice(0, msgIndex);
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id !== activeConversation.id
            ? conv
            : {
                ...conv,
                updatedAt: Date.now(),
                messages: [...trimmedHistory, updatedUserMsg, assistantMsg],
              },
        ),
      );

      void streamAssistantIntoConversation({
        conversationId: activeConversation.id,
        assistantMessageId: assistantMsg.id,
        prompt: newContent,
        modelId: selectedModel,
        composerMode,
        toolId: originalMsg.toolId ?? activeTool,
        attachments: originalMsg.attachments,
        gem: activeGem,
      });
    },
    [
      activeConversation,
      activeGem,
      activeTool,
      composerMode,
      selectedModel,
      streamAssistantIntoConversation,
    ],
  );

  const regenerateAssistantMessage = useCallback(
    (assistantMessageId: string) => {
      if (!activeConversation) return;
      const idx = activeConversation.messages.findIndex(
        (m) => m.id === assistantMessageId,
      );
      if (idx <= 0) return;

      const userPromptMsg = [...activeConversation.messages.slice(0, idx)]
        .reverse()
        .find((m) => m.role === "user");
      if (!userPromptMsg) return;

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id !== activeConversation.id
            ? conv
            : {
                ...conv,
                messages: conv.messages.map((m) =>
                  m.id !== assistantMessageId
                    ? m
                    : { ...m, content: "", isStreaming: true, feedback: null },
                ),
              },
        ),
      );

      void streamAssistantIntoConversation({
        conversationId: activeConversation.id,
        assistantMessageId,
        prompt: userPromptMsg.content,
        modelId: selectedModel,
        composerMode,
        toolId: userPromptMsg.toolId ?? null,
        attachments: userPromptMsg.attachments,
        gem: activeGem,
      });
    },
    [
      activeConversation,
      activeGem,
      composerMode,
      selectedModel,
      streamAssistantIntoConversation,
    ],
  );

  const rewriteAssistantMessage = useCallback(
    (assistantMessageId: string, style: ResponseRewriteStyle) => {
      if (!activeConversation) return;
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id !== activeConversation.id
            ? conv
            : {
                ...conv,
                messages: conv.messages.map((m) =>
                  m.id !== assistantMessageId
                    ? m
                    : {
                        ...m,
                        content: rewriteResponseContent(m.content, style),
                      },
                ),
              },
        ),
      );
    },
    [activeConversation],
  );

  const setMessageFeedback = useCallback(
    (assistantMessageId: string, feedback: "up" | "down") => {
      if (!activeConversation) return;
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id !== activeConversation.id
            ? conv
            : {
                ...conv,
                messages: conv.messages.map((m) =>
                  m.id !== assistantMessageId
                    ? m
                    : {
                        ...m,
                        feedback: m.feedback === feedback ? null : feedback,
                      },
                ),
              },
        ),
      );
    },
    [activeConversation],
  );

  const openCanvasArtifact = useCallback((artifact: GeminiCanvasArtifact) => {
    setActiveCanvas(artifact);
    setIsCanvasOpen(true);
  }, []);

  const openCodeInCanvas = useCallback((code: string, language: string) => {
    const isHtml = language.toLowerCase() === "html";
    const artifact: GeminiCanvasArtifact = {
      id: createId("canvas"),
      title: isHtml ? "HTML Preview" : `${language.toUpperCase()} Snippet`,
      language,
      kind: isHtml ? "html" : "code",
      content: code,
      updatedAt: Date.now(),
    };
    setActiveCanvas(artifact);
    setIsCanvasOpen(true);
  }, []);

  const updateActiveCanvasContent = useCallback(
    (content: string) => {
      if (!activeCanvas) return;
      const updated = { ...activeCanvas, content, updatedAt: Date.now() };
      setActiveCanvas(updated);

      if (activeConversationId) {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id !== activeConversationId
              ? conv
              : {
                  ...conv,
                  messages: conv.messages.map((msg) =>
                    msg.canvasArtifact?.id === updated.id
                      ? { ...msg, canvasArtifact: updated }
                      : msg,
                  ),
                },
          ),
        );
      }
    },
    [activeCanvas, activeConversationId],
  );

  const createGem = useCallback((gemInput: Omit<GeminiGem, "id">) => {
    const newGem: GeminiGem = {
      ...gemInput,
      id: createId("gem"),
    };
    setGems((prev) => [newGem, ...prev]);
    return newGem;
  }, []);

  const updateCustomInstructions = useCallback((customInstructions: string) => {
    setSettings((prev) => ({ ...prev, customInstructions }));
  }, []);

  const toggleConnectedApp = useCallback((appId: string) => {
    setSettings((prev) => ({
      ...prev,
      connectedApps: prev.connectedApps.map((app) =>
        app.id === appId ? { ...app, enabled: !app.enabled } : app,
      ),
    }));
  }, []);

  const clearAllHistory = useCallback(() => {
    stopStreaming();
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current.clear();
    setConversations([]);
    setActiveConversationId(null);
    setActiveCanvas(null);
    setIsCanvasOpen(false);
  }, [stopStreaming]);

  const hasCanvasInActiveConversation = Boolean(
    activeCanvas ||
      activeConversation?.messages.some((msg) => Boolean(msg.canvasArtifact)),
  );

  return {
    conversations,
    activeConversation,
    activeConversationId,
    activeView,
    setActiveView,
    gems,
    activeGem,
    activeGemId,
    settings,
    isTemporaryMode,
    selectedModel,
    setSelectedModel,
    composerMode,
    setComposerMode,
    activeTool,
    setActiveTool,
    draft,
    setDraft,
    attachments,
    addAttachments,
    removeAttachment,
    activeCanvas,
    isCanvasOpen,
    setIsCanvasOpen,
    hasCanvasInActiveConversation,
    isStreaming,
    sendPrompt,
    stopStreaming,
    startNewChat,
    toggleTemporaryMode,
    selectConversation,
    selectGem,
    pinConversation,
    renameConversation,
    deleteConversation,
    editUserMessage,
    regenerateAssistantMessage,
    rewriteAssistantMessage,
    setMessageFeedback,
    openCanvasArtifact,
    openCodeInCanvas,
    updateActiveCanvasContent,
    createGem,
    updateCustomInstructions,
    toggleConnectedApp,
    clearAllHistory,
  };
}
