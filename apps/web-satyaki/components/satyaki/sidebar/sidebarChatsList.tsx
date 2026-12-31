"use client";

import { memo, useCallback, useMemo, useState } from "react";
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
import { Skeleton } from "@repo/ui/skeleton";
import { cn } from "@repo/ui/utils";
import { SIDEBAR_CHATS_LIST_STYLES } from "@/css/sidebar.styles";
import {
  filterVisibleConversations,
  useChatsQuery,
  useRenameChatMutation,
  type ChatFilterMode,
  type SatyakiConversationSummary,
} from "@/hooks/queries/chats";
import { useActiveConversationId } from "@/hooks/useActiveConversationId";
import { getConversationPath } from "@/lib/routes";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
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
  conv: SatyakiConversationSummary;
  isActive: boolean;
  isEditing: boolean;
  onSelect: () => void;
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
            onClick={onSelect}
            className={cn(buttonVariants({ variant: "ghost" }), SIDEBAR_CHATS_LIST_STYLES.rowLink)}
          >
            {conv.pinned ? <Pin className={SIDEBAR_CHATS_LIST_STYLES.pinIcon} /> : null}
            <span className="truncate">{conv.title}</span>
          </Link>

          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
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
  const activeConversationId = useActiveConversationId();
  const { data: conversations = [], isLoading, isError, refetch } = useChatsQuery();
  const { mutate: renameChat } = useRenameChatMutation();
  const setMobileSidebarOpen = useWorkspaceStore((state) => state.setMobileSidebarOpen);

  const [chatsExpanded, setChatsExpanded] = useState(true);
  const [chatFilter, setChatFilter] = useState<ChatFilterMode>("all");
  const [editingChatId, setEditingChatId] = useState<string | null>(null);

  const visibleConversations = useMemo(
    () => filterVisibleConversations(conversations, chatFilter),
    [conversations, chatFilter],
  );

  const handleSelectConversation = useCallback(() => {
    if (isMobile) setMobileSidebarOpen(false);
  }, [isMobile, setMobileSidebarOpen]);

  const handleCommitRename = useCallback(
    (id: string, nextTitle: string) => {
      renameChat({ id, title: nextTitle });
      setEditingChatId(null);
    },
    [renameChat],
  );

  const handleCancelRename = useCallback(() => setEditingChatId(null), []);
  const ExpandIcon = chatsExpanded ? ChevronDown : ChevronRight;

  return (
    <div className={SIDEBAR_CHATS_LIST_STYLES.root}>
      <div className={SIDEBAR_CHATS_LIST_STYLES.header}>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setChatsExpanded((prev) => !prev)}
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
        isLoading ? (
          <div className={SIDEBAR_CHATS_LIST_STYLES.skeletonList}>
            <Skeleton className={SIDEBAR_CHATS_LIST_STYLES.skeletonRow} />
            <Skeleton className={SIDEBAR_CHATS_LIST_STYLES.skeletonRow} />
            <Skeleton className={SIDEBAR_CHATS_LIST_STYLES.skeletonRow} />
          </div>
        ) : isError ? (
          <div className={SIDEBAR_CHATS_LIST_STYLES.errorWrap}>
            <p className={SIDEBAR_CHATS_LIST_STYLES.errorText}>Couldn&apos;t load chats.</p>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void refetch()}
              className={SIDEBAR_CHATS_LIST_STYLES.retryBtn}
            >
              Retry
            </Button>
          </div>
        ) : visibleConversations.length === 0 ? (
          <p className={SIDEBAR_CHATS_LIST_STYLES.emptyText}>No chats match this filter.</p>
        ) : (
          <ul className={SIDEBAR_CHATS_LIST_STYLES.list}>
            {visibleConversations.map((conv) => (
              <SidebarChatRow
                key={conv.id}
                conv={conv}
                isActive={activeConversationId === conv.id}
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
