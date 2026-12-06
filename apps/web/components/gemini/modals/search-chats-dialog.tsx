"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/dialog";
import { Input } from "@repo/ui/input";
import { Badge } from "@repo/ui/badge";
import type { GeminiConversation } from "@/types/gemini";

interface SearchChatsDialogProps {
  open: boolean;
  conversations: GeminiConversation[];
  onSelectConversation: (id: string) => void;
  onClose: () => void;
}

export function SearchChatsDialog({
  open,
  conversations,
  onSelectConversation,
  onClose,
}: SearchChatsDialogProps) {
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const matches = conversations
    .filter((conv) => !conv.isTemporary)
    .filter((conv) => {
      if (!q) return true;
      if (conv.title.toLowerCase().includes(q)) return true;
      return conv.messages.some((m) => m.content.toLowerCase().includes(q));
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="top-[22%] max-w-xl translate-y-0 gap-0 overflow-hidden rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-0 shadow-2xl ring-0 sm:max-w-xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Search chats</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-3 border-b border-[var(--gemini-border)] px-4 py-2.5">
          <Search className="size-5 shrink-0 text-[var(--gemini-text-muted)]" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search chats"
            className="h-9 border-0 bg-transparent px-0 text-[15px] text-[var(--gemini-text)] shadow-none placeholder:text-[var(--gemini-text-subtle)] focus-visible:ring-0 dark:bg-transparent"
          />
        </div>

        <div className="gemini-scrollbar max-h-80 overflow-y-auto p-2">
          {matches.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--gemini-text-subtle)]">
              No matching conversations found.
            </p>
          ) : (
            <ul className="space-y-1">
              {matches.map((conv) => (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
                  >
                    <span className="truncate text-sm font-medium text-[var(--gemini-text)]">
                      {conv.title}
                    </span>
                    <Badge
                      variant="secondary"
                      className="shrink-0 bg-[var(--gemini-surface)] text-[var(--gemini-text-subtle)]"
                    >
                      {conv.messages.length} msgs
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
