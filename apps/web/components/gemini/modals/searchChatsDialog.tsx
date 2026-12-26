"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { MessageSquare, Search, X } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@repo/ui/dialog";
import { Input } from "@repo/ui/input";
import { Skeleton } from "@repo/ui/skeleton";
import { cn } from "@repo/ui/utils";
import { getConversationPath } from "@/common";
import {
  selectConversationThunk,
  selectSearchMatches,
  selectWorkspaceHydrated,
  setSearchOpen,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const SKELETON_WIDTHS = ["w-56", "w-44", "w-64", "w-52", "w-48", "w-60", "w-40", "w-52"] as const;

function formatShortRelativeTime(timestamp: number, now: number): string {
  const diffDays = Math.max(
    0,
    Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(timestamp).setHours(0, 0, 0, 0)) / 86_400_000),
  );
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo`;
  return `${Math.floor(diffDays / 365)}y`;
}

function SearchChatsDialogBody({ onClose }: { onClose: () => void }) {
  const dispatch = useAppDispatch();
  const [query, setQuery] = useState("");
  const [now] = useState(() => Date.now());
  const deferredQuery = useDeferredValue(query);
  const hydrated = useAppSelector(selectWorkspaceHydrated);
  const matches = useAppSelector((state) => selectSearchMatches(state, deferredQuery));
  const isLoading = !hydrated || query !== deferredQuery;
  const trimmedQuery = query.trim();

  return (
    <DialogContent
      showCloseButton={false}
      className="flex h-[min(38rem,85dvh)] w-[calc(100%-1.5rem)] max-w-none flex-col gap-0 overflow-hidden rounded-[40px] p-0 shadow-xl ring-0 sm:h-[min(42rem,84dvh)] sm:max-w-2xl lg:h-[min(44rem,85dvh)] lg:max-w-150 bg-background"
    >
      <DialogHeader className="sr-only">
        <DialogTitle>Search chats</DialogTitle>
      </DialogHeader>

      <div className="flex shrink-0 items-center gap-3 px-5 pt-5 pb-3 sm:px-6 sm:pb-3.5">
        <Search className="size-4.5 shrink-0 text-gemini-text-muted" />
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search chats"
          className="h-9 flex-1 border-0 bg-transparent px-0 text-[15.5px] text-gemini-text shadow-none placeholder:text-gemini-text-subtle focus-visible:ring-0 dark:bg-transparent"
        />
        <DialogClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close search dialog"
              className="shrink-0 rounded-md text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
            />
          }
        >
          <X className="size-4.5" strokeWidth={2}/>
        </DialogClose>
      </div>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-5 sm:px-4 sm:pb-6">
        <p className="px-3 pt-1 pb-2 text-xs font-medium text-gemini-text-muted">
          {trimmedQuery ? "Results" : "Recent"}
        </p>

        {isLoading ? (
          <ul className="space-y-1" aria-label="Loading conversations">
            {SKELETON_WIDTHS.map((width, index) => (
              <li key={index} className="flex items-center justify-between gap-4 rounded-xl px-3 py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <Skeleton className="size-4.5 shrink-0 rounded-sm bg-gemini-surface-hover/80" />
                  <Skeleton className={cn("h-4 max-w-full rounded-md bg-gemini-surface-hover/80", width)} />
                </div>
                <Skeleton className="h-3.5 w-12 shrink-0 rounded-md bg-gemini-surface-hover/70" />
              </li>
            ))}
          </ul>
        ) : matches.length === 0 ? (
          <p className="px-3 py-12 text-center text-sm text-gemini-text-subtle">
            {trimmedQuery ? `No matching conversations for "${trimmedQuery}".` : "No conversations yet."}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {matches.map((conv) => (
              <li key={conv.id}>
                <Link
                  href={getConversationPath(conv.id)}
                  onClick={() => {
                    dispatch(selectConversationThunk(conv.id));
                    onClose();
                  }}
                  className="flex items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-gemini-text transition-colors hover:bg-gemini-surface-hover"
                >
                  <span className="flex min-w-0 items-center gap-3.5">
                    <MessageSquare strokeWidth={1.75} className="size-4.5 shrink-0 text-gemini-text-muted" />
                    <span className="truncate text-[14.5px] ">{conv.title}</span>
                  </span>
                  <span className="shrink-0 text-xs text-gemini-text-subtle">
                    {formatShortRelativeTime(conv.updatedAt, now)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DialogContent>
  );
}

export function SearchChatsDialog() {
  const dispatch = useAppDispatch();
  const open = useAppSelector((state) => state.workspaceUi.isSearchOpen);
  if (!open) return null;

  const close = () => dispatch(setSearchOpen(false));
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <SearchChatsDialogBody onClose={close} />
    </Dialog>
  );
}
