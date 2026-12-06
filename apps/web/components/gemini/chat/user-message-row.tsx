"use client";

import { useState, type FormEvent } from "react";
import { Check, Copy, Paperclip, Pencil } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Textarea } from "@repo/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { useTransientFlag } from "@/hooks/useTransientState";
import type { GeminiMessage } from "@/types/gemini";

interface UserMessageRowProps {
  message: GeminiMessage;
  onEdit: (id: string, content: string) => void;
}

export function UserMessageRow({ message, onEdit }: UserMessageRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const { active: copied, trigger: triggerCopied } = useTransientFlag(1600);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      triggerCopied();
    } catch {
      // Clipboard unavailable
    }
  };

  if (editing) {
    const handleSubmit = (event: FormEvent) => {
      event.preventDefault();
      if (draft.trim()) {
        onEdit(message.id, draft.trim());
      }
      setEditing(false);
    };

    return (
      <div className="flex justify-end">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[85%] space-y-2 rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)] p-3 sm:max-w-[75%]"
        >
          <Textarea
            autoFocus
            rows={3}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="resize-none border-0 bg-transparent text-[15px] leading-6 text-[var(--gemini-text)] shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(message.content);
                setEditing(false);
              }}
              className="rounded-full px-3.5 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="rounded-full bg-[var(--gemini-accent)] px-4 text-xs text-[var(--gemini-accent-fg)] hover:bg-[var(--gemini-accent)]/90"
            >
              Update
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="group flex flex-col items-end gap-1.5">
      {message.attachments?.length ? (
        <div className="flex max-w-[85%] flex-wrap justify-end gap-2 sm:max-w-[72%]">
          {message.attachments.map((file) => (
            <Badge
              key={file.id}
              variant="outline"
              className="h-8 gap-2 border-[var(--gemini-border)] bg-[var(--gemini-surface)] px-3 text-xs font-normal text-[var(--gemini-text)]"
            >
              {file.previewUrl ? (
                <img
                  src={file.previewUrl}
                  alt={file.name}
                  className="size-5 rounded object-cover"
                />
              ) : (
                <Paperclip className="size-3.5 text-[var(--gemini-text-muted)]" />
              )}
              <span className="max-w-[160px] truncate">{file.name}</span>
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="flex items-start justify-end gap-1.5">
        <div className="mt-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => void handleCopy()}
                  aria-label="Copy prompt"
                  className="size-7 rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]"
                >
                  {copied ? (
                    <Check className="size-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </Button>
              }
            />
            <TooltipContent>{copied ? "Copied" : "Copy prompt"}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => {
                    setDraft(message.content);
                    setEditing(true);
                  }}
                  aria-label="Edit prompt"
                  className="size-7 rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]"
                >
                  <Pencil className="size-3.5" />
                </Button>
              }
            />
            <TooltipContent>Edit prompt</TooltipContent>
          </Tooltip>
        </div>

        <div className="max-w-[85vw] rounded-[24px] rounded-tr-[6px] bg-[var(--gemini-user-bubble)] px-4.5 py-3 text-[15.5px] leading-[1.6] text-[var(--gemini-text)] sm:max-w-[540px]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    </div>
  );
}
