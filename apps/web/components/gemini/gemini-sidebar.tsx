"use client";

import { useRef, useState } from "react";
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  GraduationCap,
  HelpCircle,
  ImagePlus,
  Laptop,
  LayoutGrid,
  ListFilter,
  Moon,
  MoreHorizontal,
  MoreVertical,
  PanelLeft,
  PanelLeftClose,
  Pencil,
  Pin,
  PinOff,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Sun,
  Trash2,
} from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@repo/ui/utils";
import { useDismissable } from "@/hooks/useDismissable";
import type { GeminiConversation, GeminiViewMode } from "@/types/gemini";
import { GeminiSparkleIcon, GemIcon } from "./gemini-icons";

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
  const { theme, setTheme } = useTheme();
  const [chatsExpanded, setChatsExpanded] = useState(true);
  const [chatFilter, setChatFilter] = useState<ChatFilterMode>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuChatId, setMenuChatId] = useState<string | null>(null);
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);

  const settingsRef = useRef<HTMLDivElement>(null);
  const chatMenuRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  useDismissable(settingsRef, settingsMenuOpen, () =>
    setSettingsMenuOpen(false),
  );
  useDismissable(chatMenuRef, menuChatId !== null, () => setMenuChatId(null));
  useDismissable(moreRef, moreOpen, () => setMoreOpen(false));
  useDismissable(filterRef, filterOpen, () => setFilterOpen(false));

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

  const navDestinations: Array<{
    id: Exclude<GeminiViewMode, "chat" | "gems" | "notebooks">;
    label: string;
    Icon: typeof LayoutGrid;
  }> = [
    { id: "library", label: "Library", Icon: LayoutGrid },
    { id: "images", label: "Images", Icon: ImagePlus },
    { id: "scheduled", label: "Scheduled", Icon: Clock },
    { id: "students", label: "Students", Icon: GraduationCap },
  ];

  const isZeroStateActive =
    activeView === "chat" && activeConversationId === null;

  const renderSidebarInner = (expanded: boolean, isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[var(--gemini-sidebar)] text-[var(--gemini-text)] select-none">
      {/* Top Sparkle / Expand-Collapse Row (lr26 side-nav-sparkle-button) */}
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

            <button
              type="button"
              onClick={isMobile ? onCloseMobile : onToggleDesktop}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex size-9 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
            >
              <PanelLeftClose className="size-[19px]" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onToggleDesktop}
            aria-label="Open sidebar"
            title="Open sidebar"
            className="group relative flex size-10 items-center justify-center rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)]"
          >
            <GeminiSparkleIcon className="size-6 transition-opacity duration-150 group-hover:opacity-0" />
            <PanelLeft className="absolute size-5 text-[var(--gemini-text-muted)] opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
          </button>
        )}
      </div>

      {/* Main Actions List (New chat + Search + Library/Images/Scheduled/Students/More/Notebooks) */}
      <div
        className={cn(
          "gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-2",
          !expanded && "flex flex-col items-center gap-1 pt-1",
        )}
      >
        {/* New Chat */}
        <button
          type="button"
          onClick={() => {
            onNewChat();
            if (isMobile) onCloseMobile();
          }}
          title="New chat"
          aria-label="New chat"
          className={cn(
            "flex items-center transition-colors",
            expanded
              ? "mb-1 h-10 w-full gap-3 rounded-full px-3.5 text-[13.5px] font-medium"
              : "size-10 justify-center rounded-full",
            isZeroStateActive
              ? "bg-[var(--gemini-surface-hover)] text-[var(--gemini-text)]"
              : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
          )}
        >
          <SquarePen className="size-[18px] shrink-0" />
          {expanded ? <span className="truncate">New chat</span> : null}
        </button>

        {/* Search Chats */}
        <button
          type="button"
          onClick={() => {
            onOpenSearch();
            if (isMobile) onCloseMobile();
          }}
          title="Search chats"
          aria-label="Search chats"
          className={cn(
            "flex items-center text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
            expanded
              ? "h-9 w-full gap-3 rounded-full px-3.5 text-[13.5px] font-normal"
              : "size-10 justify-center rounded-full",
          )}
        >
          <Search className="size-[18px] shrink-0" />
          {expanded ? <span className="truncate">Search chats</span> : null}
        </button>

        {/* Library, Images, Scheduled, Students */}
        {navDestinations.map(({ id, label, Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onSelectView(id);
                if (isMobile) onCloseMobile();
              }}
              title={label}
              aria-label={label}
              className={cn(
                "flex items-center transition-colors",
                expanded
                  ? "h-9 w-full gap-3 rounded-full px-3.5 text-[13.5px]"
                  : "size-10 justify-center rounded-full",
                active
                  ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                  : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
              )}
            >
              <Icon className="size-[18px] shrink-0" />
              {expanded ? <span className="truncate">{label}</span> : null}
            </button>
          );
        })}

        {/* More (Gems & Explore) */}
        <div ref={moreRef} className={cn("relative", expanded ? "w-full" : "")}>
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            title="More"
            aria-label="More"
            aria-expanded={moreOpen}
            className={cn(
              "flex items-center transition-colors",
              expanded
                ? "h-9 w-full gap-3 rounded-full px-3.5 text-[13.5px]"
                : "size-10 justify-center rounded-full",
              activeView === "gems"
                ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
            )}
          >
            <MoreHorizontal className="size-[18px] shrink-0" />
            {expanded ? <span className="truncate">More</span> : null}
          </button>

          {moreOpen ? (
            <div
              role="menu"
              className={cn(
                "absolute z-50 w-52 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl",
                expanded ? "left-2 top-10" : "left-12 top-0",
              )}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMoreOpen(false);
                  onSelectView("gems");
                  if (isMobile) onCloseMobile();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
              >
                <GemIcon className="size-4 text-[var(--gemini-text-muted)]" />
                <span>Gems</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenSettings("apps");
                  if (isMobile) onCloseMobile();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
              >
                <Sparkles className="size-4 text-[var(--gemini-text-muted)]" />
                <span>Connected apps</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Notebooks */}
        <button
          type="button"
          onClick={() => {
            onSelectView("notebooks");
            if (isMobile) onCloseMobile();
          }}
          title="Notebooks"
          aria-label="Notebooks"
          className={cn(
            "flex items-center transition-colors",
            expanded
              ? "h-9 w-full gap-3 rounded-full px-3.5 text-[13.5px]"
              : "size-10 justify-center rounded-full",
            activeView === "notebooks"
              ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
              : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
          )}
        >
          <BookMarked className="size-[18px] shrink-0" />
          {expanded ? <span className="truncate">Notebooks</span> : null}
        </button>

        {/* Expandable "All" Chats Section (shown when expanded) */}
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

              <div ref={filterRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFilterOpen((prev) => !prev)}
                  aria-label="Filter chats"
                  title="Filter"
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full transition-colors",
                    chatFilter !== "all"
                      ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                      : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                  )}
                >
                  <ListFilter className="size-3.5" />
                </button>

                {filterOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 top-8 z-50 w-36 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl"
                  >
                    {(
                      [
                        { id: "all", label: "All chats" },
                        { id: "pinned", label: "Pinned" },
                        { id: "tasks", label: "Tasks" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={chatFilter === opt.id}
                        onClick={() => {
                          setChatFilter(opt.id);
                          setFilterOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-xs text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                      >
                        <span>{opt.label}</span>
                        {chatFilter === opt.id ? (
                          <Check className="size-3.5 text-[var(--gemini-accent)]" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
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
                    const isMenuOpen = menuChatId === conv.id;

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
                            <input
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
                              className="h-8 w-full rounded-full border border-[var(--gemini-accent)] bg-[var(--gemini-bg)] px-3 text-[13px] text-[var(--gemini-text)] outline-none"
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

                            <button
                              type="button"
                              aria-label={`Options for ${conv.title}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setMenuChatId(isMenuOpen ? null : conv.id);
                              }}
                              className={cn(
                                "flex size-7 shrink-0 items-center justify-center rounded-full transition-opacity hover:bg-black/10 dark:hover:bg-white/10",
                                isMenuOpen || isActive
                                  ? "opacity-100"
                                  : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                              )}
                            >
                              <MoreVertical className="size-3.5" />
                            </button>
                          </div>
                        )}

                        {isMenuOpen ? (
                          <div
                            ref={chatMenuRef}
                            role="menu"
                            className="absolute right-1 top-10 z-50 w-40 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                onPinConversation(conv.id);
                                setMenuChatId(null);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                            >
                              {conv.pinned ? (
                                <>
                                  <PinOff className="size-4" />
                                  <span>Unpin</span>
                                </>
                              ) : (
                                <>
                                  <Pin className="size-4" />
                                  <span>Pin</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setEditingTitle(conv.title);
                                setEditingChatId(conv.id);
                                setMenuChatId(null);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                            >
                              <Pencil className="size-4" />
                              <span>Rename</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                onDeleteConversation(conv.id);
                                setMenuChatId(null);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--destructive)] hover:bg-[var(--gemini-surface-hover)]"
                            >
                              <Trash2 className="size-4" />
                              <span>Delete</span>
                            </button>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Bottom Footer: sidenav-mavatar-footer (User Avatar + Settings Gear) */}
      <div
        ref={settingsRef}
        className={cn(
          "relative shrink-0 px-3 pb-3 pt-2",
          expanded
            ? "flex items-center justify-between gap-2"
            : "flex flex-col items-center gap-2",
        )}
      >
        {settingsMenuOpen ? (
          <div
            role="menu"
            className={cn(
              "absolute bottom-14 z-50 w-64 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-2 shadow-xl",
              expanded ? "left-3" : "left-14 bottom-3",
            )}
          >
            <div className="px-2.5 py-1.5">
              <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
                Theme
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--gemini-surface)] p-1">
                {(
                  [
                    { id: "light", label: "Light", Icon: Sun },
                    { id: "dark", label: "Dark", Icon: Moon },
                    { id: "system", label: "Auto", Icon: Laptop },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = (theme ?? "dark") === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTheme(id)}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "bg-[var(--gemini-surface-elevated)] text-[var(--gemini-text)] shadow-xs"
                          : "text-[var(--gemini-text-muted)] hover:text-[var(--gemini-text)]",
                      )}
                    >
                      <Icon className="size-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="my-1 border-t border-[var(--gemini-border)]/70" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setSettingsMenuOpen(false);
                onOpenSettings("instructions");
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
            >
              <span>Saved info</span>
              <ChevronRight className="size-4 text-[var(--gemini-text-subtle)]" />
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setSettingsMenuOpen(false);
                onOpenSettings("apps");
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
            >
              <span>Connected apps</span>
              <Check className="size-4 text-[var(--gemini-accent)]" />
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setSettingsMenuOpen(false);
                onOpenSettings("shortcuts");
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
            >
              <span className="flex items-center gap-2">
                <HelpCircle className="size-4 text-[var(--gemini-text-muted)]" />
                <span>Help & shortcuts</span>
              </span>
            </button>
          </div>
        ) : null}

        {/* Account Avatar (mavatar-footer-left) */}
        <button
          type="button"
          onClick={() => setSettingsMenuOpen((prev) => !prev)}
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
            <span className="flex size-full items-center justify-center rounded-full bg-[var(--gemini-sidebar)] text-xs font-semibold text-[var(--gemini-text)]">
              A
            </span>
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

        {/* Settings Gear (mavatar-settings-button) */}
        <button
          type="button"
          onClick={() => setSettingsMenuOpen((prev) => !prev)}
          title="Settings"
          aria-label="Settings"
          aria-expanded={settingsMenuOpen}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
        >
          <Settings className="size-[19px]" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent collapsible rail (collapsed by default like lr26) */}
      <aside
        aria-label="Side navigation"
        className={cn(
          "hidden shrink-0 overflow-visible transition-[width] duration-300 ease-[cubic-bezier(0.2,0,0,1)] md:block",
          isDesktopExpanded ? "w-[280px]" : "w-[68px]",
        )}
      >
        {renderSidebarInner(isDesktopExpanded, false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
          />
          <aside
            aria-label="Mobile navigation"
            className="relative z-10 h-full w-[284px] max-w-[85vw] shadow-2xl"
          >
            {renderSidebarInner(true, true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
