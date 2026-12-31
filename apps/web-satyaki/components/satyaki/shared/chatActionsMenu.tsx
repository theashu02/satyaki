"use client";

import { useRouter } from "next/navigation";
import { Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem } from "@repo/ui/dropdown-menu";
import { CHAT_ACTIONS_MENU_STYLES } from "@/css/shared.styles";
import { useDeleteChatMutation, useTogglePinChatMutation } from "@/hooks/queries/chats";
import { useActiveConversationId } from "@/hooks/useActiveConversationId";
import { APP_ROUTES } from "@/lib/routes";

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
  const router = useRouter();
  const activeConversationId = useActiveConversationId();
  const togglePin = useTogglePinChatMutation();
  const deleteChat = useDeleteChatMutation();

  const handleDelete = () => {
    deleteChat.mutate(conversationId);
    if (activeConversationId === conversationId) {
      router.push(APP_ROUTES.chat);
    }
  };

  const PinIcon = pinned ? PinOff : Pin;

  return (
    <DropdownMenuContent align={align} className={CHAT_ACTIONS_MENU_STYLES.content}>
      <DropdownMenuItem
        onClick={() => togglePin.mutate(conversationId)}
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
