"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Compass,
  GraduationCap,
  HelpCircle,
  Laptop,
  Layers,
  Menu,
  MessageCircleDashed,
  Moon,
  MoreVertical,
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
import type {
  GeminiConversation,
  GeminiGem,
  GeminiViewMode,
} from "@/types/gemini";
import { GemIcon } from "./gemini-icons";

interface GeminiSidebarProps {
  conversations: GeminiConversation[];
  activeConversationId: string | null;
  activeView: GeminiViewMode;
  activeGemId: string | null;
  gems: GeminiGem[];
  isDesktopExpanded: boolean;
  isMobileOpen: boolean;
  isTemporaryMode: boolean;
  onToggleDesktop: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onToggleTemporary: () => void;
  onSelectConversation: (id: string) => void;
  onSelectView: (view: GeminiViewMode) => void;
  onSelectGem: (gemId: string) => void;
  onPinConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenSearch: () => void;
  onOpenSettings: (tab: "instructions" | "apps" | "shortcuts") => void;
}

function renderGemMiniIcon(icon: GeminiGem["icon"]): ReactNode {
  switch (icon) {
    case "code":
      return <Code2 className="size-4" />;
    case "pen":
      return <Pencil className="size-4" />;
    case "graduation":
      return <GraduationCap className="size-4" />;
    case "compass":
      return <Compass className="size-4" />;
    case "sparkles":
      return <Sparkles className="size-4" />;
  }
}

export function GeminiSidebar({
  conversations,
  activeConversationId,
  activeView,
  activeGemId,
  gems,
  isDesktopExpanded,
  isMobileOpen,
  isTemporaryMode,
  onToggleDesktop,
  onCloseMobile,
  onNewChat,
  onToggleTemporary,
  onSelectConversation,
  onSelectView,
  onSelectGem,
  onPinConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenSearch,
  onOpenSettings,
}: GeminiSidebarProps) {
  const { theme, setTheme } = useTheme();
  const [gemsOpen, setGemsOpen] = useState(false);
  const [menuChatId, setMenuChatId] = useState<string | null>(null);
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);

  const settingsRef = useRef<HTMLDivElement>(null);
  const chatMenuRef = useRef<HTMLDivElement>(null);

  useDismissable(settingsRef, settingsMenuOpen, () =>
    setSettingsMenuOpen(false),
  );
  useDismissable(chatMenuRef, menuChatId !== null, () => setMenuChatId(null));

  const visibleConversations = [...conversations]
    .filter((conv) => !conv.isTemporary)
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

  const renderSidebarInner = (expanded: boolean, isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[var(--gemini-sidebar)] text-[var(--gemini-text)] select-none">
      {/* Top control row */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center px-3",
          expanded ? "justify-between" : "justify-center",
        )}
      >
        <button
          type="button"
          onClick={isMobile ? onCloseMobile : onToggleDesktop}
          aria-label={expanded ? "Collapse menu" : "Expand menu"}
          title={expanded ? "Collapse menu" : "Expand menu"}
          className="flex size-10 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
        >
          <Menu className="size-5" />
        </button>

        {expanded ? (
          <button
            type="button"
            onClick={() => {
              onOpenSearch();
              if (isMobile) onCloseMobile();
            }}
            aria-label="Search chats"
            title="Search chats (Ctrl+K)"
            className="flex size-10 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            <Search className="size-[19px]" />
          </button>
        ) : null}
      </div>

      {/* Primary action row: New chat + Temporary chat */}
      <div className={cn("px-3 pb-2", !expanded && "flex flex-col items-center")}>
        {expanded ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                if (isMobile) onCloseMobile();
              }}
              className={cn(
                "flex h-10 flex-1 items-center gap-3 rounded-full px-3.5 text-sm font-medium transition-colors",
                activeConversationId === null &&
                  activeView === "chat" &&
                  !isTemporaryMode
                  ? "text-[var(--gemini-text-subtle)] hover:bg-[var(--gemini-surface-hover)]"
                  : "text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]",
              )}
            >
              <SquarePen className="size-[18px] shrink-0" />
              <span className="truncate">New chat</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleTemporary();
                if (isMobile) onCloseMobile();
              }}
              title={
                isTemporaryMode ? "Exit temporary chat" : "Temporary chat"
              }
              aria-label="Temporary chat"
              aria-pressed={isTemporaryMode}
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full transition-colors",
                isTemporaryMode
                  ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                  : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
              )}
            >
              <MessageCircleDashed className="size-[19px]" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onNewChat}
            title="New chat"
            aria-label="New chat"
            className="flex size-10 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            <SquarePen className="size-[19px]" />
          </button>
        )}
      </div>

      {/* Scrollable navigation & chat history */}
      {expanded ? (
        <div className="gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {/* My stuff + Gems */}
          <div className="space-y-0.5 py-1">
            <button
              type="button"
              onClick={() => {
                onSelectView("my-stuff");
                if (isMobile) onCloseMobile();
              }}
              className={cn(
                "flex h-9 w-full items-center gap-3 rounded-full px-3.5 text-[13.5px] font-medium transition-colors",
                activeView === "my-stuff"
                  ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                  : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
              )}
            >
              <Layers className="size-[17px] shrink-0" />
              <span className="truncate">My stuff</span>
            </button>

            <div>
              <button
                type="button"
                onClick={() => setGemsOpen((prev) => !prev)}
                className={cn(
                  "flex h-9 w-full items-center justify-between rounded-full px-3.5 text-[13.5px] font-medium transition-colors",
                  activeView === "gems"
                    ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                    : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                )}
              >
                <span className="flex items-center gap-3 truncate">
                  <GemIcon className="size-[17px] shrink-0" />
                  <span>Gems</span>
                </span>
                {gemsOpen ? (
                  <ChevronDown className="size-4 shrink-0 opacity-70" />
                ) : (
                  <ChevronRight className="size-4 shrink-0 opacity-70" />
                )}
              </button>

              {gemsOpen ? (
                <div className="mt-1 space-y-0.5 pl-3">
                  {gems.slice(0, 4).map((gem) => (
                    <button
                      key={gem.id}
                      type="button"
                      onClick={() => {
                        onSelectGem(gem.id);
                        if (isMobile) onCloseMobile();
                      }}
                      className={cn(
                        "flex h-8 w-full items-center gap-2.5 rounded-full px-3 text-[13px] transition-colors",
                        activeGemId === gem.id && activeConversationId === null
                          ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                          : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                      )}
                    >
                      <span
                        className="flex size-5 shrink-0 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: gem.accentColor }}
                      >
                        {renderGemMiniIcon(gem.icon)}
                      </span>
                      <span className="truncate">{gem.name}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectView("gems");
                      if (isMobile) onCloseMobile();
                    }}
                    className="flex h-8 w-full items-center gap-2.5 rounded-full px-3 text-[13px] text-[var(--gemini-accent)] transition-colors hover:bg-[var(--gemini-surface-hover)]"
                  >
                    <Sparkles className="size-3.5 shrink-0" />
                    <span>Explore Gems</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* Chats List */}
          <div className="mt-4">
            <div className="px-3.5 pb-1.5 text-xs font-medium text-[var(--gemini-text-subtle)]">
              Chats
            </div>

            {visibleConversations.length === 0 ? (
              <p className="px-3.5 py-2 text-xs text-[var(--gemini-text-subtle)]">
                Your recent chats will appear here.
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
                            className="flex min-w-0 flex-1 items-center gap-2 pl-3.5 pr-1 text-left text-[13.5px]"
                          >
                            {conv.pinned ? (
                              <Pin className="size-3.5 shrink-0 opacity-75" />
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
                          className="absolute right-1 top-10 z-50 w-40 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-lg"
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
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* Sticky Footer: Settings & Help */}
      <div ref={settingsRef} className="relative shrink-0 px-3 pb-3 pt-1">
        {settingsMenuOpen ? (
          <div
            role="menu"
            className="absolute bottom-14 left-3 z-50 w-64 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-2 shadow-xl"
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
                  const active = (theme ?? "system") === id;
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

        <button
          type="button"
          onClick={() => setSettingsMenuOpen((prev) => !prev)}
          title="Settings and help"
          aria-label="Settings and help"
          aria-expanded={settingsMenuOpen}
          className={cn(
            "flex h-10 items-center rounded-full text-[13.5px] text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
            expanded ? "w-full gap-3 px-3.5" : "mx-auto w-10 justify-center",
          )}
        >
          <Settings className="size-[18px] shrink-0" />
          {expanded ? <span className="truncate">Settings and help</span> : null}
        </button>

        {expanded ? (
          <div className="mt-1 flex items-center gap-2 px-3.5 py-1 text-[11px] text-[var(--gemini-text-subtle)]">
            <span className="size-1.5 shrink-0 rounded-full bg-[var(--gemini-text-subtle)]" />
            <span className="truncate">Gemini web workspace · Local</span>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent collapsible rail */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          "hidden shrink-0 overflow-visible transition-[width] duration-200 ease-[cubic-bezier(0.2,0,0,1)] md:block",
          isDesktopExpanded ? "w-[288px]" : "w-[68px]",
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
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
          />
          <aside
            aria-label="Mobile navigation"
            className="relative z-10 h-full w-[288px] max-w-[84vw] shadow-2xl"
          >
            {renderSidebarInner(true, true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
