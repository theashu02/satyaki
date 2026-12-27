"use client";

import { memo } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Button } from "@repo/ui/button";
import { COMPOSER_SEND_STYLES as s } from "@/css/composer.styles";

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
        variant="ghost"
        size="icon"
        onClick={onStop}
        aria-label="Stop generating"
        className={s.stopBtn}
      >
        <Square className={s.stopIcon} />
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
      className={s.sendBtn}
    >
      <ArrowUp className={s.sendIcon} />
    </Button>
  );
});
