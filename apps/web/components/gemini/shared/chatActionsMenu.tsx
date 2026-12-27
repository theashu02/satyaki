"use client";

import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem } from "@repo/ui/dropdown-menu";
import { APP_ROUTES } from "@/common";
import { CHAT_ACTIONS_MENU_STYLES } from "@/css/shared.styles";
import { deleteConversationThunk, togglePinConversation } from "@/store";
import { useAppDispatch, useAppStore } from "@/store/hooks";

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
    const isDeletingActive = store.getState().workspaceUi.activeConversationId === conversationId;
    dispatch(deleteConversationThunk(conversationId));
    if (isDeletingActive && segment !== null) {
      router.push(APP_ROUTES.chat);
    }
  };

  const PinIcon = pinned ? PinOff : Pin;

  return (
    <DropdownMenuContent align={align} className={CHAT_ACTIONS_MENU_STYLES.content}>
      <DropdownMenuItem
        onClick={() => dispatch(togglePinConversation(conversationId))}
        className={CHAT_ACTIONS_MENU_STYLES.item}
      >
        <PinIcon className={CHAT_ACTIONS_MENU_STYLES.icon} />
        <span>{pinned ? "Unpin" : "Pin"}</span>
      </DropdownMenuItem>
      <DropdownMenuItem onClick={onStartRename} className={CHAT_ACTIONS_MENU_STYLES.item}>
        <Pencil className={CHAT_ACTIONS_MENU_STYLES.icon} />
        <span>Rename</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        variant="destructive"
        onClick={handleDelete}
        className={CHAT_ACTIONS_MENU_STYLES.destructiveItem}
      >
        <Trash2 className={CHAT_ACTIONS_MENU_STYLES.icon} />
        <span>Delete</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
