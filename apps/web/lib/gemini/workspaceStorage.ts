import type {
  GeminiConversation,
  GeminiGem,
  GeminiSettings,
} from "@/types/gemini";

export const STORAGE_KEYS = {
  conversations: "satyaki.gemini.conversations.v1",
  gems: "satyaki.gemini.gems.v1",
  settings: "satyaki.gemini.settings.v1",
} as const;

export function readStoredJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeStoredJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / restricted privacy mode errors
  }
}

/**
 * Strips temporary chats, streaming flags, and volatile `blob:` object URLs before persistence.
 */
export function serializeConversationsForStorage(
  conversations: GeminiConversation[],
): GeminiConversation[] {
  return conversations
    .filter((conv) => !conv.isTemporary)
    .map((conv) => ({
      ...conv,
      messages: conv.messages.map((msg) => ({
        ...msg,
        isStreaming: false,
        generatedImage:
          msg.generatedImage &&
          (msg.generatedImage.stage === "refining" ||
            msg.generatedImage.stage === "generating" ||
            msg.generatedImage.stage === "uploading")
            ? {
                ...msg.generatedImage,
                stage: "error",
                error: "Generation interrupted before completion.",
              }
            : msg.generatedImage,
        webSearch:
          msg.webSearch &&
          (msg.webSearch.status === "preparing" ||
            msg.webSearch.status === "searching")
            ? {
                ...msg.webSearch,
                status: "cancelled",
              }
            : msg.webSearch,
        mcpToolCalls: msg.mcpToolCalls?.map((call) =>
          call.status === "calling"
            ? {
                ...call,
                status: "error",
                error: "Tool call interrupted before completion.",
              }
            : call,
        ),
        attachments: msg.attachments?.map((att) => ({
          id: att.id,
          name: att.name,
          size: att.size,
          mimeType: att.mimeType,
        })),
      })),
    }));
}

export interface PersistedWorkspaceData {
  conversations?: GeminiConversation[];
  gems?: GeminiGem[];
  settings?: GeminiSettings;
}

export function loadPersistedWorkspace(): PersistedWorkspaceData {
  const savedConvs = readStoredJson<GeminiConversation[]>(
    STORAGE_KEYS.conversations,
  );
  const savedGems = readStoredJson<GeminiGem[]>(STORAGE_KEYS.gems);
  const savedSettings = readStoredJson<GeminiSettings>(STORAGE_KEYS.settings);

  return {
    conversations: Array.isArray(savedConvs) ? savedConvs : undefined,
    gems: Array.isArray(savedGems) ? savedGems : undefined,
    settings: savedSettings ?? undefined,
  };
}
