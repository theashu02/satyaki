"use client";

import { memo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ListFilter, MoreVertical, Pin } from "lucide-react";
import { Button, buttonVariants } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import { getConversationPath } from "@/common";
import { SIDEBAR_CHATS_LIST_STYLES } from "@/css/sidebar.styles";
import { useSidebarChatsList } from "@/hooks/sidebarHooks/useSidebarChatsList";
import type { ChatFilterMode, VisibleConversationSummary } from "@/store";
import { ChatActionsMenuContent } from "../shared/chatActionsMenu";
import { InlineRenameForm } from "../shared/inlineRenameForm";

const FILTER_OPTIONS: ReadonlyArray<{ id: ChatFilterMode; label: string }> = [
  { id: "all", label: "All chats" },
  { id: "pinned", label: "Pinned" },
  { id: "tasks", label: "Tasks" },
];

const SidebarChatRow = memo(function SidebarChatRow({
  conv,
  isActive,
  isEditing,
  onSelect,
  onStartRename,
  onCommitRename,
  onCancelRename,
}: {
  conv: VisibleConversationSummary;
  isActive: boolean;
  isEditing: boolean;
  onSelect: (id: string) => void;
  onStartRename: (id: string) => void;
  onCommitRename: (id: string, nextTitle: string) => void;
  onCancelRename: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <li className={SIDEBAR_CHATS_LIST_STYLES.row}>
      {isEditing ? (
        <InlineRenameForm
          initialTitle={conv.title}
          ariaLabel="Rename conversation"
          formClassName={SIDEBAR_CHATS_LIST_STYLES.renameForm}
          inputClassName={SIDEBAR_CHATS_LIST_STYLES.renameInput}
          onCommit={(nextTitle) => onCommitRename(conv.id, nextTitle)}
          onCancel={onCancelRename}
        />
      ) : (
        <div
          className={cn(
            SIDEBAR_CHATS_LIST_STYLES.rowSurface,
            isActive ? SIDEBAR_CHATS_LIST_STYLES.rowActive : SIDEBAR_CHATS_LIST_STYLES.rowIdle,
          )}
        >
          <Link
            href={getConversationPath(conv.id)}
            prefetch={false}
            onClick={() => onSelect(conv.id)}
            aria-current={isActive ? "page" : undefined}
            className={cn(buttonVariants({ variant: "ghost" }), SIDEBAR_CHATS_LIST_STYLES.rowLink)}
          >
            {conv.pinned ? <Pin className={SIDEBAR_CHATS_LIST_STYLES.pinIcon} /> : null}
            <span className="truncate">{conv.title}</span>
          </Link>

          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Options for ${conv.title}`}
                  className={cn(
                    SIDEBAR_CHATS_LIST_STYLES.menuBtn,
                    isActive
                      ? SIDEBAR_CHATS_LIST_STYLES.menuBtnVisible
                      : SIDEBAR_CHATS_LIST_STYLES.menuBtnHover,
                  )}
                >
                  <MoreVertical className={SIDEBAR_CHATS_LIST_STYLES.smallIcon} />
                </Button>
              }
            />
            {menuOpen ? (
              <ChatActionsMenuContent
                conversationId={conv.id}
                pinned={conv.pinned}
                onStartRename={() => onStartRename(conv.id)}
              />
            ) : null}
          </DropdownMenu>
        </div>
      )}
    </li>
  );
});

export function SidebarChatsList({ isMobile }: { isMobile: boolean }) {
  const {
    activeRouteConversationId,
    chatsExpanded,
    setChatsExpanded,
    chatFilter,
    setChatFilter,
    editingChatId,
    setEditingChatId,
    visibleConversations,
    handleSelectConversation,
    handleCommitRename,
    handleCancelRename,
  } = useSidebarChatsList(isMobile);
  const ExpandIcon = chatsExpanded ? ChevronDown : ChevronRight;

  return (
    <div className={SIDEBAR_CHATS_LIST_STYLES.root}>
      <div className={SIDEBAR_CHATS_LIST_STYLES.header}>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => setChatsExpanded((prev) => !prev)}
          aria-expanded={chatsExpanded}
          className={SIDEBAR_CHATS_LIST_STYLES.expandBtn}
        >
          <span>All</span>
          <ExpandIcon className={SIDEBAR_CHATS_LIST_STYLES.smallIcon} />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Filter chats"
                className={cn(
                  SIDEBAR_CHATS_LIST_STYLES.filterBtn,
                  chatFilter !== "all"
                    ? SIDEBAR_CHATS_LIST_STYLES.filterBtnActive
                    : SIDEBAR_CHATS_LIST_STYLES.filterBtnIdle,
                )}
              >
                <ListFilter className={SIDEBAR_CHATS_LIST_STYLES.smallIcon} />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className={SIDEBAR_CHATS_LIST_STYLES.filterMenu}>
            <DropdownMenuRadioGroup
              value={chatFilter}
              onValueChange={(val) => setChatFilter(val as ChatFilterMode)}
            >
              {FILTER_OPTIONS.map((opt) => (
                <DropdownMenuRadioItem
                  key={opt.id}
                  value={opt.id}
                  className={SIDEBAR_CHATS_LIST_STYLES.filterItem}
                >
                  {opt.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {chatsExpanded ? (
        visibleConversations.length === 0 ? (
          <p className={SIDEBAR_CHATS_LIST_STYLES.emptyText}>No chats match this filter.</p>
        ) : (
          <ul className={SIDEBAR_CHATS_LIST_STYLES.list}>
            {visibleConversations.map((conv) => (
              <SidebarChatRow
                key={conv.id}
                conv={conv}
                isActive={activeRouteConversationId === conv.id}
                isEditing={editingChatId === conv.id}
                onSelect={handleSelectConversation}
                onStartRename={setEditingChatId}
                onCommitRename={handleCommitRename}
                onCancelRename={handleCancelRename}
              />
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
