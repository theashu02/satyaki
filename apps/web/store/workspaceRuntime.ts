import { revokePendingDownloads } from "@/lib/gemini/download";
import type { GeminiMessage } from "@/types/gemini";

/**
 * Per-store mutable side-effect registry for non-serializable resources
 * (AbortController and blob object URLs), keeping Redux state strictly JSON-serializable.
 */
export interface WorkspaceRuntime {
  createStreamController: () => AbortController;
  isCurrentController: (controller: AbortController) => boolean;
  clearControllerIfCurrent: (controller: AbortController) => void;
  registerExternalAbort: (handler: () => void) => () => void;
  abortStream: () => void;
  trackObjectUrl: (url: string) => string;
  revokeObjectUrl: (url?: string) => void;
  revokeMessageAttachmentUrls: (messages: GeminiMessage[]) => void;
  revokeAllObjectUrls: () => void;
  dispose: () => void;
}

export function createWorkspaceRuntime(): WorkspaceRuntime {
  let activeStreamController: AbortController | null = null;
  const externalAbortHandlers = new Set<() => void>();
  const objectUrls = new Set<string>();

  const revokeObjectUrl = (url?: string) => {
    if (!url) return;
    if (objectUrls.has(url)) {
      objectUrls.delete(url);
      URL.revokeObjectURL(url);
    }
  };

  const revokeAllObjectUrls = () => {
    for (const url of objectUrls) {
      URL.revokeObjectURL(url);
    }
    objectUrls.clear();
  };

  const abortStream = () => {
    if (activeStreamController) {
      activeStreamController.abort();
      activeStreamController = null;
    }
    for (const handler of [...externalAbortHandlers]) {
      handler();
    }
  };

  return {
    createStreamController() {
      abortStream();
      const controller = new AbortController();
      activeStreamController = controller;
      return controller;
    },
    isCurrentController(controller) {
      return activeStreamController === controller;
    },
    clearControllerIfCurrent(controller) {
      if (activeStreamController === controller) {
        activeStreamController = null;
      }
    },
    registerExternalAbort(handler) {
      externalAbortHandlers.add(handler);
      return () => {
        externalAbortHandlers.delete(handler);
      };
    },
    abortStream,
    trackObjectUrl(url) {
      objectUrls.add(url);
      return url;
    },
    revokeObjectUrl,
    revokeMessageAttachmentUrls(messages) {
      for (const msg of messages) {
        if (!msg.attachments) continue;
        for (const att of msg.attachments) {
          revokeObjectUrl(att.previewUrl);
        }
      }
    },
    revokeAllObjectUrls,
    dispose() {
      abortStream();
      externalAbortHandlers.clear();
      revokeAllObjectUrls();
      revokePendingDownloads();
    },
  };
}
