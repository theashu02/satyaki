import type { GeminiMessage } from "@/common/types";
import { revokePendingDownloads } from "@/common/utils/download";

export interface WorkspaceRuntime {
  registerExternalAbort: (handler: () => void) => () => void;
  abortStream: () => void;
  trackObjectUrl: (url: string) => string;
  revokeObjectUrl: (url?: string) => void;
  revokeMessageAttachmentUrls: (messages: GeminiMessage[]) => void;
  revokeAllObjectUrls: () => void;
  dispose: () => void;
}

export function createWorkspaceRuntime(): WorkspaceRuntime {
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
    for (const handler of [...externalAbortHandlers]) {
      handler();
    }
  };

  return {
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
