"use client";

import { memo, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  ListFilter,
  MoreVertical,
  Pin,
} from "lucide-react";
import { Button, buttonVariants } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import { decodeRouteParam, getConversationPath } from "@/common";
import {
  areVisibleConversationListsEqual,
  makeSelectVisibleConversations,
  renameConversation,
  selectConversationThunk,
  setMobileSidebarOpen,
  type ChatFilterMode,
  type VisibleConversationSummary,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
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
    <li className="group relative">
      {isEditing ? (
        <InlineRenameForm
          initialTitle={conv.title}
          ariaLabel="Rename conversation"
          formClassName="px-1 py-0.5"
          inputClassName="px-3 text-[13px]"
          onCommit={(nextTitle) => onCommitRename(conv.id, nextTitle)}
          onCancel={onCancelRename}
        />
      ) : (
        <div
          className={cn(
            "flex h-8.5 items-center justify-between rounded-full pr-1 transition-colors",
            isActive
              ? "bg-gemini-bg/80 text-gemini-text dark:bg-gemini-bg/90"
              : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
          )}
        >
          <Link
            href={getConversationPath(conv.id)}
            onClick={() => onSelect(conv.id)}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "h-8.5 min-w-0 flex-1 justify-start gap-2 rounded-full pl-3 pr-1 text-left text-[13px] font-normal hover:bg-transparent hover:text-inherit",
            )}
          >
            {conv.pinned ? <Pin className="size-3 shrink-0 opacity-75" /> : null}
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
                    "size-7 shrink-0 rounded-full transition-opacity hover:bg-foreground/10",
                    isActive
                      ? "opacity-100"
                      : "opacity-80 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100",
                  )}
                >
                  <MoreVertical className="size-3.5" />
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
  const dispatch = useAppDispatch();
  const params = useParams<{ conversationId?: string | string[] }>();
  const rawConversationId = Array.isArray(params?.conversationId)
    ? params.conversationId[0]
    : params?.conversationId;
  const activeRouteConversationId = rawConversationId
    ? decodeRouteParam(rawConversationId)
    : null;

  const [chatsExpanded, setChatsExpanded] = useState(true);
  const [chatFilter, setChatFilter] = useState<ChatFilterMode>("all");
  const [editingChatId, setEditingChatId] = useState<string | null>(null);

  const selectVisible = useMemo(makeSelectVisibleConversations, []);
  const visibleConversations = useAppSelector(
    (state) => selectVisible(state, chatFilter),
    areVisibleConversationListsEqual,
  );

  const handleSelectConversation = useCallback(
    (id: string) => {
      if (activeRouteConversationId !== id) {
        dispatch(selectConversationThunk(id));
      }
      if (isMobile) {
        dispatch(setMobileSidebarOpen(false));
      }
    },
    [activeRouteConversationId, dispatch, isMobile],
  );

  const handleCommitRename = useCallback(
    (id: string, nextTitle: string) => {
      dispatch(renameConversation({ id, title: nextTitle }));
      setEditingChatId(null);
    },
    [dispatch],
  );

  const handleCancelRename = useCallback(() => {
    setEditingChatId(null);
  }, []);

  return (
    <div className="mt-4 pt-2">
      <div className="flex items-center justify-between px-2 pb-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => setChatsExpanded((prev) => !prev)}
          aria-expanded={chatsExpanded}
          className="h-auto gap-1.5 rounded-full px-1.5 py-1 text-xs font-medium text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
        >
          <span>All</span>
          {chatsExpanded ? (
            <ChevronDown className="size-3.5" />
          ) : (
            <ChevronRight className="size-3.5" />
          )}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Filter chats"
                className={cn(
                  "size-7 rounded-full",
                  chatFilter !== "all"
                    ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                    : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
                )}
              >
                <ListFilter className="size-3.5" />
              </Button>
            }
          />
          <DropdownMenuContent
            align="end"
            className="w-36 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
          >
            <DropdownMenuRadioGroup
              value={chatFilter}
              onValueChange={(val) => setChatFilter(val as ChatFilterMode)}
            >
              {FILTER_OPTIONS.map((opt) => (
                <DropdownMenuRadioItem
                  key={opt.id}
                  value={opt.id}
                  className="rounded-xl py-1.5 pl-3 text-xs text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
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
          <p className="px-3.5 py-2 text-xs text-gemini-text-subtle">
            No chats match this filter.
          </p>
        ) : (
          <ul className="space-y-0.5">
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
