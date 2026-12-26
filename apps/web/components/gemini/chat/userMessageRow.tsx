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
import { TooltipIconButton } from "../shared/tooltipIconButton";
import {
  useChatStreamActions,
  useChatStreamMessages,
  useChatStreamStatus,
} from "./chatStreamContext";

export const UserMessageRow = memo(function UserMessageRow({
  messageId,
}: {
  messageId: string;
}) {
  const { editUserMessage } = useChatStreamActions();
  const { status: chatStatus } = useChatStreamStatus();
  const { messagesById } = useChatStreamMessages();
  const message = useAppSelector((state) =>
    selectMessageById(state, messageId),
  );
  const liveMessage = messagesById.get(messageId);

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
      <div className="mx-auto flex w-full max-w-177 justify-end">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[85%] space-y-2 rounded-3xl border border-gemini-border bg-gemini-surface p-3.5 sm:max-w-[78%]"
        >
          <Textarea
            autoFocus
            rows={3}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="resize-none border-0 bg-transparent text-[15px] leading-6 text-gemini-text shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(renderedText);
                setEditing(false);
              }}
              className="rounded-full px-3.5 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="rounded-full bg-gemini-accent px-4 text-xs text-gemini-accent-fg hover:bg-gemini-accent/90"
            >
              Update
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="group mx-auto flex w-full max-w-177 flex-col items-end gap-1.5">
      {message?.attachments?.length ? (
        <div className="flex max-w-[85%] flex-wrap justify-end gap-2 sm:max-w-[72%]">
          {message.attachments.map((file) => (
            <Badge
              key={file.id}
              variant="outline"
              className="h-8 gap-2 border-gemini-border bg-gemini-surface px-3 text-xs font-normal text-gemini-text"
            >
              {file.previewUrl ? (
                <Image
                  src={file.previewUrl}
                  alt={file.name}
                  width={20}
                  height={20}
                  unoptimized
                  className="size-5 rounded object-cover"
                />
              ) : (
                <Paperclip className="size-3.5 text-gemini-text-muted" />
              )}
              <span className="max-w-40 truncate">{file.name}</span>
              {file.documentAttachmentKind ? (
                <span className="rounded-sm bg-gemini-surface-elevated px-1.5 py-0.5 text-[10px] font-medium uppercase text-gemini-text-subtle">
                  {file.documentAttachmentKind}
                </span>
              ) : null}
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="max-w-[86vw] rounded-[28px] bg-gemini-user-bubble px-5 py-3 text-[15.5px] leading-[1.55] text-gemini-text sm:max-w-115 sm:text-[16px]">
        {parts.map((part, idx) =>
          isTextUIPart(part) ? (
            <p key={idx} className="whitespace-pre-wrap wrap-break-word">
              {part.text}
            </p>
          ) : null,
        )}
      </div>

      <div className="flex items-center gap-0.5 pr-1 opacity-65 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
        <TooltipIconButton
          tooltip={copied ? "Copied" : "Copy prompt"}
          size="icon-xs"
          onClick={() => void copyText(renderedText)}
          aria-label="Copy prompt"
          className="size-7 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover"
        >
          {copied ? (
            <Check className="size-3.5 text-gemini-success" />
          ) : (
            <Copy className="size-3.5" />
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
          className="size-7 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover"
        >
          <Pencil className="size-3.5" />
        </TooltipIconButton>
      </div>
    </div>
  );
});
