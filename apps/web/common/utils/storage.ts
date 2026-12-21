import type {
  GeminiConversation,
  GeminiGem,
  GeminiSettings,
} from "@/common/types";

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

/*
 * Strips temporary chats, streaming flags, and volatile `blob:` object URLs before persistence.
 */
export function serializeConversationsForStorage(
  conversations: GeminiConversation[],
): GeminiConversation[] {
  const result: GeminiConversation[] = [];
  for (const conv of conversations) {
    if (conv.isTemporary) continue;

    let convChanged = false;
    const messages = conv.messages.map((msg) => {
      const needsImageReset =
        msg.generatedImage !== undefined &&
        (msg.generatedImage.stage === "refining" ||
          msg.generatedImage.stage === "generating" ||
          msg.generatedImage.stage === "uploading");
      const needsSearchReset =
        msg.webSearch !== undefined &&
        (msg.webSearch.status === "preparing" ||
          msg.webSearch.status === "searching");
      const needsToolReset =
        msg.mcpToolCalls?.some((call) => call.status === "calling") ?? false;
      const needsAttachmentStrip =
        msg.attachments?.some(
          (att) =>
            att.previewUrl !== undefined ||
            att.documentAttachmentId !== undefined ||
            att.documentAttachmentKind !== undefined ||
            att.documentUploadStage !== undefined ||
            att.documentUploadError !== undefined,
        ) ?? false;

      if (
        msg.isStreaming === false &&
        !needsImageReset &&
        !needsSearchReset &&
        !needsToolReset &&
        !needsAttachmentStrip
      ) {
        return msg;
      }

      convChanged = true;
      return {
        ...msg,
        isStreaming: false,
        ...(needsImageReset && msg.generatedImage
          ? {
              generatedImage: {
                ...msg.generatedImage,
                stage: "error" as const,
                error: "Generation interrupted before completion.",
              },
            }
          : {}),
        ...(needsSearchReset && msg.webSearch
          ? {
              webSearch: {
                ...msg.webSearch,
                status: "cancelled" as const,
              },
            }
          : {}),
        ...(needsToolReset && msg.mcpToolCalls
          ? {
              mcpToolCalls: msg.mcpToolCalls.map((call) =>
                call.status === "calling"
                  ? {
                      ...call,
                      status: "error" as const,
                      error: "Tool call interrupted before completion.",
                    }
                  : call,
              ),
            }
          : {}),
        ...(needsAttachmentStrip && msg.attachments
          ? {
              attachments: msg.attachments.map((att) => ({
                id: att.id,
                name: att.name,
                size: att.size,
                mimeType: att.mimeType,
              })),
            }
          : {}),
      };
    });

    result.push(convChanged ? { ...conv, messages } : conv);
  }
  return result;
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
