"use client";

import { useDeferredValue, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/dialog";
import { Input } from "@repo/ui/input";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectSearchMatches } from "@/store/selectors";
import { selectConversationThunk } from "@/store/workspaceThunks";
import { setSearchOpen } from "@/store/workspaceUiSlice";

export function SearchChatsDialog() {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const router = useRouter();
  const open = useAppSelector((state) => state.workspaceUi.isSearchOpen);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const matches = useAppSelector((state) =>
    selectSearchMatches(state, deferredQuery),
  );

  const handleClose = () => {
    setQuery("");
    dispatch(setSearchOpen(false));
  };

  if (!open) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="top-[22%] max-w-xl translate-y-0 gap-0 overflow-hidden rounded-3xl border border-gemini-border bg-gemini-surface-elevated p-0 shadow-2xl ring-0 sm:max-w-xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Search chats</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-3 border-b border-gemini-border px-4 py-2.5">
          <Search className="size-5 shrink-0 text-gemini-text-muted" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search chats"
            className="h-9 border-0 bg-transparent px-0 text-[15px] text-gemini-text shadow-none placeholder:text-gemini-text-subtle focus-visible:ring-0 dark:bg-transparent"
          />
        </div>

        <div className="gemini-scrollbar max-h-80 overflow-y-auto p-2">
          {matches.length === 0 ? (
            <p className="py-8 text-center text-sm text-gemini-text-subtle">
              No matching conversations found.
            </p>
          ) : (
            <ul className="space-y-1">
              {matches.map((conv) => (
                <li key={conv.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      const targetPath = `/app/${encodeURIComponent(conv.id)}`;
                      dispatch(selectConversationThunk(conv.id));
                      if (pathname !== targetPath) {
                        router.push(targetPath);
                      }
                      handleClose();
                    }}
                    className="h-auto w-full justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left font-normal hover:bg-gemini-surface-hover"
                  >
                    <span className="truncate text-sm font-medium text-gemini-text">
                      {conv.title}
                    </span>
                    <Badge
                      variant="secondary"
                      className="shrink-0 bg-gemini-surface text-gemini-text-subtle"
                    >
                      {conv.messages.length} msgs
                    </Badge>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
