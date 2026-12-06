"use client";

import { useState } from "react";
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  GraduationCap,
  HelpCircle,
  ImagePlus,
  LayoutGrid,
  ListFilter,
  MoreHorizontal,
  MoreVertical,
  PanelLeft,
  PanelLeftClose,
  Pin,
  Search,
  Settings,
  Sparkles,
  SquarePen,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@repo/ui/avatar";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Input } from "@repo/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Separator } from "@repo/ui/separator";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import type { GeminiConversation, GeminiViewMode } from "@/types/gemini";
import { GeminiSparkleIcon, GemIcon } from "./gemini-icons";
import { ChatActionsMenuContent } from "./shared/chat-actions-menu";
import { ThemeSwitcher } from "./shared/theme-switcher";

interface GeminiSidebarProps {
  conversations: GeminiConversation[];
  activeConversationId: string | null;
  activeView: GeminiViewMode;
  isDesktopExpanded: boolean;
  isMobileOpen: boolean;
  onToggleDesktop: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onSelectView: (view: GeminiViewMode) => void;
  onPinConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenSearch: () => void;
  onOpenSettings: (tab: "instructions" | "apps" | "shortcuts") => void;
}

type ChatFilterMode = "all" | "pinned" | "tasks";

const NAV_DESTINATIONS: Array<{
  id: Exclude<GeminiViewMode, "chat" | "gems" | "notebooks">;
  label: string;
  Icon: typeof LayoutGrid;
}> = [
  { id: "library", label: "Library", Icon: LayoutGrid },
  { id: "images", label: "Images", Icon: ImagePlus },
  { id: "scheduled", label: "Scheduled", Icon: Clock },
  { id: "students", label: "Students", Icon: GraduationCap },
];

export function GeminiSidebar({
  conversations,
  activeConversationId,
  activeView,
  isDesktopExpanded,
  isMobileOpen,
  onToggleDesktop,
  onCloseMobile,
  onNewChat,
  onSelectConversation,
  onSelectView,
  onPinConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenSearch,
  onOpenSettings,
}: GeminiSidebarProps) {
  const [chatsExpanded, setChatsExpanded] = useState(true);
  const [chatFilter, setChatFilter] = useState<ChatFilterMode>("all");
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);

  const visibleConversations = [...conversations]
    .filter((conv) => !conv.isTemporary)
    .filter((conv) => {
      if (chatFilter === "pinned") return conv.pinned;
      if (chatFilter === "tasks") return Boolean(conv.isTask);
      return true;
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });

  const commitRename = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingChatId(null);
  };

  const isZeroStateActive =
    activeView === "chat" && activeConversationId === null;

  const renderRailButton = (options: {
    label: string;
    active?: boolean;
    expanded: boolean;
    onClick: () => void;
    icon: React.ReactNode;
  }) => {
    const btn = (
      <Button
        type="button"
        variant="ghost"
        onClick={options.onClick}
        aria-label={options.label}
        className={cn(
          "transition-colors",
          options.expanded
            ? "h-9 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-normal"
            : "size-10 justify-center rounded-full p-0",
          options.active
            ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)] hover:bg-[var(--gemini-surface-active)]"
            : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
        )}
      >
        {options.icon}
        {options.expanded ? (
          <span className="truncate">{options.label}</span>
        ) : null}
      </Button>
    );

    if (options.expanded) return btn;

    return (
      <Tooltip>
        <TooltipTrigger render={btn} />
        <TooltipContent side="right" sideOffset={8}>
          {options.label}
        </TooltipContent>
      </Tooltip>
    );
  };

  const renderSidebarInner = (expanded: boolean, isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[var(--gemini-sidebar)] text-[var(--gemini-text)] select-none">
      {/* Top Sparkle / Expand-Collapse Row (lr26) */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center px-3",
          expanded ? "justify-between" : "justify-center",
        )}
      >
        {expanded ? (
          <>
            <button
              type="button"
              onClick={() => {
                onNewChat();
                if (isMobile) onCloseMobile();
              }}
              aria-label="Gemini – new chat"
              className="flex items-center gap-2.5 rounded-full px-2 py-1.5 transition-colors hover:bg-[var(--gemini-surface-hover)]"
            >
              <GeminiSparkleIcon className="size-6" />
              <span className="text-[19px] font-medium tracking-[-0.02em] text-[var(--gemini-text)]">
                Gemini
              </span>
            </button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={isMobile ? onCloseMobile : onToggleDesktop}
              aria-label="Collapse sidebar"
              className="size-9 rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
            >
              <PanelLeftClose className="size-[19px]" />
            </Button>
          </>
        ) : (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={onToggleDesktop}
                  aria-label="Open sidebar"
                  className="group relative size-10 rounded-full hover:bg-[var(--gemini-surface-hover)]"
                >
                  <GeminiSparkleIcon className="size-6 transition-opacity duration-150 group-hover:opacity-0" />
                  <PanelLeft className="absolute size-5 text-[var(--gemini-text-muted)] opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                </Button>
              }
            />
            <TooltipContent side="right" sideOffset={8}>
              Open sidebar
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Scrollable Rail Actions & Chats */}
      <div
        className={cn(
          "gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-2",
          !expanded && "flex flex-col items-center gap-1 pt-1",
        )}
      >
        {/* New Chat */}
        {expanded ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onNewChat();
              if (isMobile) onCloseMobile();
            }}
            className={cn(
              "mb-1 h-10 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-medium",
              isZeroStateActive
                ? "bg-[var(--gemini-surface-hover)] text-[var(--gemini-text)]"
                : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
            )}
          >
            <SquarePen className="size-[18px] shrink-0" />
            <span className="truncate">New chat</span>
          </Button>
        ) : (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={onNewChat}
                  aria-label="New chat"
                  className={cn(
                    "size-10 rounded-full",
                    isZeroStateActive
                      ? "bg-[var(--gemini-surface-hover)] text-[var(--gemini-text)]"
                      : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                  )}
                >
                  <SquarePen className="size-[18px]" />
                </Button>
              }
            />
            <TooltipContent side="right" sideOffset={8}>
              New chat
            </TooltipContent>
          </Tooltip>
        )}

        {/* Search Chats */}
        {renderRailButton({
          label: "Search chats",
          expanded,
          onClick: () => {
            onOpenSearch();
            if (isMobile) onCloseMobile();
          },
          icon: <Search className="size-[18px] shrink-0" />,
        })}

        {/* Library, Images, Scheduled, Students */}
        {NAV_DESTINATIONS.map(({ id, label, Icon }) =>
          renderRailButton({
            label,
            active: activeView === id,
            expanded,
            onClick: () => {
              onSelectView(id);
              if (isMobile) onCloseMobile();
            },
            icon: <Icon className="size-[18px] shrink-0" />,
          }),
        )}

        {/* More (Gems & Connected Apps) */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                aria-label="More"
                title={expanded ? undefined : "More"}
                className={cn(
                  expanded
                    ? "h-9 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-normal"
                    : "size-10 justify-center rounded-full p-0",
                  activeView === "gems"
                    ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                    : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                )}
              >
                <MoreHorizontal className="size-[18px] shrink-0" />
                {expanded ? <span className="truncate">More</span> : null}
              </Button>
            }
          />
          <DropdownMenuContent
            side={expanded ? "bottom" : "right"}
            align="start"
            className="w-52 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl ring-0"
          >
            <DropdownMenuItem
              onClick={() => {
                onSelectView("gems");
                if (isMobile) onCloseMobile();
              }}
              className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]"
            >
              <GemIcon className="size-4 text-[var(--gemini-text-muted)]" />
              <span>Gems</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                onOpenSettings("apps");
                if (isMobile) onCloseMobile();
              }}
              className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]"
            >
              <Sparkles className="size-4 text-[var(--gemini-text-muted)]" />
              <span>Connected apps</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Notebooks */}
        {renderRailButton({
          label: "Notebooks",
          active: activeView === "notebooks",
          expanded,
          onClick: () => {
            onSelectView("notebooks");
            if (isMobile) onCloseMobile();
          },
          icon: <BookMarked className="size-[18px] shrink-0" />,
        })}

        {/* Expandable "All" Chats Section */}
        {expanded ? (
          <div className="mt-4 pt-2">
            <div className="flex items-center justify-between px-2 pb-1">
              <button
                type="button"
                onClick={() => setChatsExpanded((prev) => !prev)}
                aria-expanded={chatsExpanded}
                className="flex items-center gap-1.5 rounded-full px-1.5 py-1 text-xs font-medium text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
              >
                <span>All</span>
                {chatsExpanded ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronRight className="size-3.5" />
                )}
              </button>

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
                          ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                          : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                      )}
                    >
                      <ListFilter className="size-3.5" />
                    </Button>
                  }
                />
                <DropdownMenuContent
                  align="end"
                  className="w-36 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl ring-0"
                >
                  <DropdownMenuRadioGroup
                    value={chatFilter}
                    onValueChange={(val) =>
                      setChatFilter(val as ChatFilterMode)
                    }
                  >
                    {(
                      [
                        { id: "all", label: "All chats" },
                        { id: "pinned", label: "Pinned" },
                        { id: "tasks", label: "Tasks" },
                      ] as const
                    ).map((opt) => (
                      <DropdownMenuRadioItem
                        key={opt.id}
                        value={opt.id}
                        className="rounded-xl py-1.5 pl-3 text-xs text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]"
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
                <p className="px-3.5 py-2 text-xs text-[var(--gemini-text-subtle)]">
                  No chats match this filter.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {visibleConversations.map((conv) => {
                    const isActive =
                      activeView === "chat" && activeConversationId === conv.id;
                    const isEditing = editingChatId === conv.id;

                    return (
                      <li key={conv.id} className="group relative">
                        {isEditing ? (
                          <form
                            onSubmit={(event) => {
                              event.preventDefault();
                              commitRename(conv.id);
                            }}
                            className="px-1 py-0.5"
                          >
                            <Input
                              autoFocus
                              value={editingTitle}
                              onChange={(event) =>
                                setEditingTitle(event.target.value)
                              }
                              onBlur={() => commitRename(conv.id)}
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  setEditingChatId(null);
                                }
                              }}
                              aria-label="Rename conversation"
                              className="h-8 rounded-full border-[var(--gemini-accent)] bg-[var(--gemini-bg)] px-3 text-[13px] focus-visible:ring-0"
                            />
                          </form>
                        ) : (
                          <div
                            className={cn(
                              "flex h-9 items-center justify-between rounded-full pr-1 transition-colors",
                              isActive
                                ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                                : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onSelectConversation(conv.id);
                                if (isMobile) onCloseMobile();
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 pl-3.5 pr-1 text-left text-[13px]"
                            >
                              {conv.pinned ? (
                                <Pin className="size-3 shrink-0 opacity-75" />
                              ) : null}
                              <span className="truncate">{conv.title}</span>
                            </button>

                            <DropdownMenu>
                              <DropdownMenuTrigger
                                render={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={`Options for ${conv.title}`}
                                    className={cn(
                                      "size-7 shrink-0 rounded-full transition-opacity hover:bg-black/10 dark:hover:bg-white/10",
                                      isActive
                                        ? "opacity-100"
                                        : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                                    )}
                                  >
                                    <MoreVertical className="size-3.5" />
                                  </Button>
                                }
                              />
                              <ChatActionsMenuContent
                                pinned={conv.pinned}
                                onTogglePin={() => onPinConversation(conv.id)}
                                onStartRename={() => {
                                  setEditingTitle(conv.title);
                                  setEditingChatId(conv.id);
                                }}
                                onDelete={() => onDeleteConversation(conv.id)}
                              />
                            </DropdownMenu>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Bottom Footer: sidenav-mavatar-footer (Avatar + Settings Popover) */}
      <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
        <div
          className={cn(
            "shrink-0 px-3 pb-3 pt-2",
            expanded
              ? "flex items-center justify-between gap-2"
              : "flex flex-col items-center gap-2",
          )}
        >
          <PopoverTrigger
            render={
              <button
                type="button"
                title="Workspace Account"
                aria-label="Workspace Account"
                className={cn(
                  "flex items-center gap-2.5 rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)]",
                  expanded ? "min-w-0 flex-1 p-1 pr-3" : "p-0.5",
                )}
              >
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-full p-[1.5px]"
                  style={{
                    background:
                      "conic-gradient(#ea4335 0deg 90deg, #4285f4 90deg 210deg, #34a853 210deg 300deg, #fbbc05 300deg 360deg)",
                  }}
                >
                  <Avatar className="size-full after:border-0">
                    <AvatarFallback className="bg-[var(--gemini-sidebar)] text-xs font-semibold text-[var(--gemini-text)]">
                      A
                    </AvatarFallback>
                  </Avatar>
                </span>
                {expanded ? (
                  <span className="min-w-0 text-left">
                    <span className="block truncate text-xs font-medium text-[var(--gemini-text)]">
                      Workspace
                    </span>
                    <span className="block truncate text-[11px] text-[var(--gemini-text-subtle)]">
                      Gemini Neon
                    </span>
                  </span>
                ) : null}
              </button>
            }
          />

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Settings"
                  onClick={() => setSettingsOpen((prev) => !prev)}
                  className="size-9 shrink-0 rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
                >
                  <Settings className="size-[19px]" />
                </Button>
              }
            />
            <TooltipContent side="right" sideOffset={8}>
              Settings
            </TooltipContent>
          </Tooltip>
        </div>

        <PopoverContent
          side={expanded ? "top" : "right"}
          align="start"
          sideOffset={8}
          className="w-64 gap-1 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-2 shadow-2xl ring-0"
        >
          <ThemeSwitcher />
          <Separator className="my-1 bg-[var(--gemini-border)]/70" />
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              onOpenSettings("instructions");
            }}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
          >
            <span>Saved info</span>
            <ChevronRight className="size-4 text-[var(--gemini-text-subtle)]" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              onOpenSettings("apps");
            }}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
          >
            <span>Connected apps</span>
            <Check className="size-4 text-[var(--gemini-accent)]" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              onOpenSettings("shortcuts");
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
          >
            <HelpCircle className="size-4 text-[var(--gemini-text-muted)]" />
            <span>Help & shortcuts</span>
          </button>
        </PopoverContent>
      </Popover>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible icon rail */}
      <aside
        aria-label="Side navigation"
        className={cn(
          "hidden shrink-0 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.2,0,0,1)] md:block",
          isDesktopExpanded ? "w-[280px]" : "w-[68px]",
        )}
      >
        {renderSidebarInner(isDesktopExpanded, false)}
      </aside>

      {/* Mobile slide-over drawer powered by shadcn Sheet */}
      <Sheet
        open={isMobileOpen}
        onOpenChange={(open) => {
          if (!open) onCloseMobile();
        }}
      >
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[284px] max-w-[85vw] border-r border-[var(--gemini-border)] bg-[var(--gemini-sidebar)] p-0 md:hidden"
        >
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          {renderSidebarInner(true, true)}
        </SheetContent>
      </Sheet>
    </>
  );
}
