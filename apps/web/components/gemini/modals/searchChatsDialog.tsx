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
import { SEARCH_CHATS_DIALOG_STYLES } from "@/css/modals.styles";
import {
  selectConversationThunk,
  selectSearchMatches,
  selectWorkspaceHydrated,
  setSearchOpen,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const RELATIVE_UNITS = [
  [365, "y"],
  [30, "mo"],
  [7, "w"],
  [1, "d"],
] as const;

function formatShortRelativeTime(timestamp: number, todayStart: number): string {
  const diffDays = Math.max(
    0,
    Math.round((todayStart - new Date(timestamp).setHours(0, 0, 0, 0)) / 86_400_000),
  );
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  for (const [days, suffix] of RELATIVE_UNITS) {
    if (diffDays >= days) return `${Math.floor(diffDays / days)}${suffix}`;
  }
  return "Today";
}

function SearchChatsDialogBody({ onClose }: { onClose: () => void }) {
  const dispatch = useAppDispatch();
  const [query, setQuery] = useState("");
  const [todayStart] = useState(() => new Date().setHours(0, 0, 0, 0));
  const deferredQuery = useDeferredValue(query);
  const hydrated = useAppSelector(selectWorkspaceHydrated);
  const matches = useAppSelector((state) => selectSearchMatches(state, deferredQuery));
  const isLoading = !hydrated || query !== deferredQuery;
  const trimmedQuery = query.trim();

  return (
    <DialogContent showCloseButton={false} className={SEARCH_CHATS_DIALOG_STYLES.content}>
      <DialogHeader className={SEARCH_CHATS_DIALOG_STYLES.srHeader}>
        <DialogTitle>Search chats</DialogTitle>
      </DialogHeader>

      <div className={SEARCH_CHATS_DIALOG_STYLES.searchBar}>
        <Search className={SEARCH_CHATS_DIALOG_STYLES.searchIcon} />
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search chats"
          className={SEARCH_CHATS_DIALOG_STYLES.searchInput}
        />
        <DialogClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close search dialog"
              className={SEARCH_CHATS_DIALOG_STYLES.closeBtn}
            />
          }
        >
          <X className={SEARCH_CHATS_DIALOG_STYLES.closeIcon} strokeWidth={2} />
        </DialogClose>
      </div>

      <div className={SEARCH_CHATS_DIALOG_STYLES.body}>
        <p className={SEARCH_CHATS_DIALOG_STYLES.sectionLabel}>
          {trimmedQuery ? "Results" : "Recent"}
        </p>

        {isLoading ? (
          <ul
            className={SEARCH_CHATS_DIALOG_STYLES.skeletonList}
            aria-label="Loading conversations"
          >
            {SEARCH_CHATS_DIALOG_STYLES.skeletonWidths.map((width, index) => (
              <li key={index} className={SEARCH_CHATS_DIALOG_STYLES.skeletonRow}>
                <div className={SEARCH_CHATS_DIALOG_STYLES.skeletonLead}>
                  <Skeleton className={SEARCH_CHATS_DIALOG_STYLES.skeletonIcon} />
                  <Skeleton className={cn(SEARCH_CHATS_DIALOG_STYLES.skeletonTitle, width)} />
                </div>
                <Skeleton className={SEARCH_CHATS_DIALOG_STYLES.skeletonTime} />
              </li>
            ))}
          </ul>
        ) : matches.length === 0 ? (
          <p className={SEARCH_CHATS_DIALOG_STYLES.emptyState}>
            {trimmedQuery
              ? `No matching conversations for "${trimmedQuery}".`
              : "No conversations yet."}
          </p>
        ) : (
          <ul className={SEARCH_CHATS_DIALOG_STYLES.matchList}>
            {matches.map((conv) => (
              <li key={conv.id}>
                <Link
                  href={getConversationPath(conv.id)}
                  prefetch={false}
                  onClick={() => {
                    dispatch(selectConversationThunk(conv.id));
                    onClose();
                  }}
                  className={SEARCH_CHATS_DIALOG_STYLES.matchLink}
                >
                  <span className={SEARCH_CHATS_DIALOG_STYLES.matchLead}>
                    <MessageSquare
                      strokeWidth={1.75}
                      className={SEARCH_CHATS_DIALOG_STYLES.matchIcon}
                    />
                    <span className={SEARCH_CHATS_DIALOG_STYLES.matchTitle}>{conv.title}</span>
                  </span>
                  <span className={SEARCH_CHATS_DIALOG_STYLES.matchTime}>
                    {formatShortRelativeTime(conv.updatedAt, todayStart)}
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
