"use client";

import { Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import {
  DropdownMenuContent,
  DropdownMenuItem,
} from "@repo/ui/dropdown-menu";

interface ChatActionsMenuContentProps {
  pinned: boolean;
  align?: "start" | "center" | "end";
  onTogglePin: () => void;
  onStartRename: () => void;
  onDelete: () => void;
}

export function ChatActionsMenuContent({
  pinned,
  align = "end",
  onTogglePin,
  onStartRename,
  onDelete,
}: ChatActionsMenuContentProps) {
  return (
    <DropdownMenuContent
      align={align}
      className="w-40 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl ring-0"
    >
      <DropdownMenuItem
        onClick={onTogglePin}
        className="gap-2.5 rounded-xl px-3 py-2 text-[13px] text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]"
      >
        {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
        <span>{pinned ? "Unpin" : "Pin"}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onStartRename}
        className="gap-2.5 rounded-xl px-3 py-2 text-[13px] text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]"
      >
        <Pencil className="size-4" />
        <span>Rename</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        variant="destructive"
        onClick={onDelete}
        className="gap-2.5 rounded-xl px-3 py-2 text-[13px]"
      >
        <Trash2 className="size-4" />
        <span>Delete</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
