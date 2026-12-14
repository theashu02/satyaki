"use client";

import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem } from "@repo/ui/dropdown-menu";
import { APP_ROUTES } from "@/common/config/routes";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import { togglePinConversation } from "@/store/slices/conversations";
import { deleteConversationThunk } from "@/store/thunks";

interface ChatActionsMenuContentProps {
  conversationId: string;
  pinned: boolean;
  align?: "start" | "center" | "end";
  onStartRename: () => void;
}

export function ChatActionsMenuContent({
  conversationId,
  pinned,
  align = "end",
  onStartRename,
}: ChatActionsMenuContentProps) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();

  const handleDelete = () => {
    const isDeletingActive =
      store.getState().workspaceUi.activeConversationId === conversationId;
    dispatch(deleteConversationThunk(conversationId));
    if (isDeletingActive && segment !== null) {
      router.push(APP_ROUTES.chat);
    }
  };

  return (
    <DropdownMenuContent
      align={align}
      className="w-40 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
    >
      <DropdownMenuItem
        onClick={() => dispatch(togglePinConversation(conversationId))}
        className="gap-2.5 rounded-xl px-3 py-2 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
      >
        {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
        <span>{pinned ? "Unpin" : "Pin"}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onStartRename}
        className="gap-2.5 rounded-xl px-3 py-2 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
      >
        <Pencil className="size-4" />
        <span>Rename</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        variant="destructive"
        onClick={handleDelete}
        className="gap-2.5 rounded-xl px-3 py-2 text-[13px]"
      >
        <Trash2 className="size-4" />
        <span>Delete</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
