"use client";

import { memo, useState, type FormEvent } from "react";
import Image from "next/image";
import { isTextUIPart } from "ai";
import { Check, Copy, Paperclip, Pencil } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Textarea } from "@repo/ui/textarea";
import { useClipboardCopy } from "@/hooks";
import { getMessageParts } from "@/hooks/chat/uiMessageParts";
import { selectMessageById } from "@/store";
import { useAppSelector } from "@/store/hooks";
import { USER_MESSAGE_ROW_STYLES as s } from "@/css/chat.styles";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import {
  useChatStreamActions,
  useChatStreamStatus,
  useLiveMessage,
} from "./chatStreamContext";

export const UserMessageRow = memo(function UserMessageRow({
  messageId,
}: {
  messageId: string;
}) {
  const { editUserMessage } = useChatStreamActions();
  const { status: chatStatus } = useChatStreamStatus();
  const liveMessage = useLiveMessage(messageId);
  const message = useAppSelector((state) =>
    selectMessageById(state, messageId),
  );

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const { copied, copyText } = useClipboardCopy(1600);

  if (!message && !liveMessage) return null;

  const parts = getMessageParts(liveMessage ?? message);
  const renderedText = parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("\n");
  const isBusy = chatStatus === "submitted" || chatStatus === "streaming";

  if (editing) {
    const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (draft.trim()) {
        void editUserMessage(messageId, draft.trim());
      }
      setEditing(false);
    };

    return (
      <div className={s.editWrap}>
        <form onSubmit={handleSubmit} className={s.editForm}>
          <Textarea
            autoFocus
            rows={3}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className={s.editTextarea}
          />
          <div className={s.editActions}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(renderedText);
                setEditing(false);
              }}
              className={s.cancelBtn}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" className={s.updateBtn}>
              Update
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className={s.root}>
      {message?.attachments?.length ? (
        <div className={s.attachmentsWrap}>
          {message.attachments.map((file) => (
            <Badge key={file.id} variant="outline" className={s.attachmentBadge}>
              {file.previewUrl ? (
                <Image
                  src={file.previewUrl}
                  alt={file.name}
                  width={20}
                  height={20}
                  unoptimized
                  className={s.attachmentThumb}
                />
              ) : (
                <Paperclip className={s.attachmentIcon} />
              )}
              <span className={s.attachmentName}>{file.name}</span>
              {file.documentAttachmentKind ? (
                <span className={s.attachmentKind}>
                  {file.documentAttachmentKind}
                </span>
              ) : null}
            </Badge>
          ))}
        </div>
      ) : null}

      <div className={s.bubble}>
        {parts.map((part, idx) =>
          isTextUIPart(part) ? (
            <p key={idx} className={s.paragraph}>
              {part.text}
            </p>
          ) : null,
        )}
      </div>

      <div className={s.actions}>
        <TooltipIconButton
          tooltip={copied ? "Copied" : "Copy prompt"}
          size="icon-xs"
          onClick={() => void copyText(renderedText)}
          aria-label="Copy prompt"
          className={s.actionBtn}
        >
          {copied ? (
            <Check className={s.copiedIcon} />
          ) : (
            <Copy className={s.actionIcon} />
          )}
        </TooltipIconButton>

        <TooltipIconButton
          tooltip="Edit prompt"
          size="icon-xs"
          onClick={() => {
            if (isBusy) return;
            setDraft(renderedText);
            setEditing(true);
          }}
          aria-label="Edit prompt"
          className={s.actionBtn}
        >
          <Pencil className={s.actionIcon} />
        </TooltipIconButton>
      </div>
    </div>
  );
});
