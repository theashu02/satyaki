"use client";

import { memo } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Button } from "@repo/ui/button";

interface ComposerSendActionProps {
  hasDraft: boolean;
  isImageMode: boolean;
  hasAttachments: boolean;
  hasUploadingAttachment?: boolean;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
}

export const ComposerSendAction = memo(function ComposerSendAction({
  hasDraft,
  isImageMode,
  hasAttachments,
  hasUploadingAttachment,
  isStreaming,
  onSend,
  onStop,
}: ComposerSendActionProps) {
  const canSend =
    (isImageMode ? hasDraft : hasDraft || hasAttachments) && !isStreaming;

  if (isStreaming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onStop}
        aria-label="Stop generating"
        className="size-9 shrink-0 rounded-full bg-gemini-surface-hover text-gemini-text hover:opacity-90"
      >
        <Square className="size-3.5 fill-current" />
      </Button>
    );
  }

  if (!canSend) return null;

  return (
    <Button
      type="button"
      size="icon"
      disabled={Boolean(hasUploadingAttachment)}
      onClick={onSend}
      aria-label="Send message"
      className="size-9 shrink-0 rounded-full bg-gemini-accent text-gemini-accent-fg transition-transform duration-150 hover:bg-gemini-accent/90 active:scale-95 disabled:opacity-50"
    >
      <ArrowUp className="size-4.5" />
    </Button>
  );
});
