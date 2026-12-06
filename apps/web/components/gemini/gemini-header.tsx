"use client";

import { useRef, useState } from "react";
import {
  ChevronDown,
  Code2,
  Grip,
  Laptop,
  MessageCircleDashed,
  Moon,
  Pencil,
  Pin,
  PinOff,
  Sun,
  Trash2,
} from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@repo/ui/utils";
import { useDismissable } from "@/hooks/useDismissable";
import { GOOGLE_APPS_SHORTCUTS } from "@/lib/gemini/constants";
import type { GeminiConversation } from "@/types/gemini";
import { GeminiSparkleIcon } from "./gemini-icons";

interface GeminiHeaderProps {
  activeConversation: GeminiConversation | null;
  isTemporaryMode: boolean;
  hasCanvasArtifact: boolean;
  isCanvasOpen: boolean;
  onOpenMobileSidebar: () => void;
  onNewChat: () => void;
  onToggleTemporary: () => void;
  onToggleCanvas: () => void;
  onPinConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: (tab: "instructions" | "apps" | "shortcuts") => void;
}

export function GeminiHeader({
  activeConversation,
  isTemporaryMode,
  hasCanvasArtifact,
  isCanvasOpen,
  onOpenMobileSidebar,
  onNewChat,
  onToggleTemporary,
  onToggleCanvas,
  onPinConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenSettings,
}: GeminiHeaderProps) {
  const { theme, setTheme } = useTheme();
  const [titleMenuOpen, setTitleMenuOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

  const titleMenuRef = useRef<HTMLDivElement>(null);
  const appsRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useDismissable(titleMenuRef, titleMenuOpen, () => setTitleMenuOpen(false));
  useDismissable(appsRef, appsOpen, () => setAppsOpen(false));
  useDismissable(accountRef, accountOpen, () => setAccountOpen(false));

  const submitRename = () => {
    if (activeConversation && draftTitle.trim()) {
      onRenameConversation(activeConversation.id, draftTitle.trim());
    }
    setIsRenaming(false);
  };

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 px-3 sm:px-5">
      {/* Left section: mobile sparkle menu button + optional temporary badge */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open sidebar"
          className="flex size-10 items-center justify-center rounded-full transition-colors hover:bg-[var(--gemini-surface-hover)] md:hidden"
        >
          <GeminiSparkleIcon className="size-6" />
        </button>

        {activeConversation ? (
          <button
            type="button"
            onClick={onNewChat}
            className="rounded-xl px-2 py-1 text-[18px] font-medium tracking-[-0.02em] text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)] md:hidden"
          >
            Gemini
          </button>
        ) : null}

        {isTemporaryMode ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--gemini-border)] bg-[var(--gemini-surface)] px-3 py-1 text-xs font-medium text-[var(--gemini-text-muted)]">
            <MessageCircleDashed className="size-3.5" />
            <span>Temporary chat</span>
          </span>
        ) : null}
      </div>

      {/* Center section: active chat title dropdown */}
      {activeConversation && !activeConversation.isTemporary ? (
        <div
          ref={titleMenuRef}
          className="relative hidden min-w-0 max-w-[340px] md:block"
        >
          {isRenaming ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitRename();
              }}
            >
              <input
                autoFocus
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                onBlur={submitRename}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setIsRenaming(false);
                }}
                aria-label="Rename active chat"
                className="h-8 w-60 rounded-full border border-[var(--gemini-accent)] bg-[var(--gemini-bg)] px-3.5 text-center text-sm text-[var(--gemini-text)] outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setTitleMenuOpen((prev) => !prev)}
              className="flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-[var(--gemini-text)] transition-colors hover:bg-[var(--gemini-surface-hover)]"
            >
              <span className="truncate">{activeConversation.title}</span>
              <ChevronDown className="size-4 shrink-0 text-[var(--gemini-text-subtle)]" />
            </button>
          )}

          {titleMenuOpen ? (
            <div
              role="menu"
              className="absolute left-1/2 top-11 z-40 w-44 -translate-x-1/2 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onPinConversation(activeConversation.id);
                  setTitleMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
              >
                {activeConversation.pinned ? (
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
                  setDraftTitle(activeConversation.title);
                  setIsRenaming(true);
                  setTitleMenuOpen(false);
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
                  onDeleteConversation(activeConversation.id);
                  setTitleMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--destructive)] hover:bg-[var(--gemini-surface-hover)]"
              >
                <Trash2 className="size-4" />
                <span>Delete</span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Right section: Canvas toggle, Temporary chat button, Google Apps 9-dot, Mobile Avatar */}
      <div className="flex shrink-0 items-center gap-1.5">
        {hasCanvasArtifact ? (
          <button
            type="button"
            onClick={onToggleCanvas}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
              isCanvasOpen
                ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                : "bg-[var(--gemini-surface)] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]",
            )}
          >
            <Code2 className="size-4" />
            <span className="hidden sm:inline">Canvas</span>
          </button>
        ) : null}

        {/* Turn on temporary chat (temp-chat-button in top-bar-actions) */}
        <button
          type="button"
          onClick={onToggleTemporary}
          aria-label="Turn on temporary chat"
          title={isTemporaryMode ? "Exit temporary chat" : "Turn on temporary chat"}
          aria-pressed={isTemporaryMode}
          className={cn(
            "flex size-10 items-center justify-center rounded-full transition-colors",
            isTemporaryMode
              ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
              : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
          )}
        >
          <MessageCircleDashed className="size-[19px]" />
        </button>

        {/* Google Apps 9-dots launcher (boqOnegoogleliteOgbOneGoogleBar) */}
        <div ref={appsRef} className="relative">
          <button
            type="button"
            onClick={() => setAppsOpen((prev) => !prev)}
            aria-label="Google apps"
            title="Google apps"
            aria-expanded={appsOpen}
            className="flex size-10 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            <Grip className="size-5" />
          </button>

          {appsOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-12 z-50 w-72 rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-3 shadow-2xl"
            >
              <div className="grid grid-cols-3 gap-1.5">
                {GOOGLE_APPS_SHORTCUTS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setAppsOpen(false);
                      onOpenSettings("apps");
                    }}
                    className="flex flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition-colors hover:bg-[var(--gemini-surface-hover)]"
                  >
                    <span
                      className="flex size-9 items-center justify-center rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: app.color }}
                    >
                      {app.label.slice(0, 1)}
                    </span>
                    <span className="text-xs text-[var(--gemini-text)]">
                      {app.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Mobile account avatar (hidden on desktop since desktop uses sidenav-mavatar-footer) */}
        <div ref={accountRef} className="relative md:hidden">
          <button
            type="button"
            onClick={() => setAccountOpen((prev) => !prev)}
            aria-label="Google Account"
            className="flex size-9 items-center justify-center rounded-full p-[1.5px]"
            style={{
              background:
                "conic-gradient(#ea4335 0deg 90deg, #4285f4 90deg 210deg, #34a853 210deg 300deg, #fbbc05 300deg 360deg)",
            }}
          >
            <span className="flex size-full items-center justify-center rounded-full bg-[var(--gemini-bg)] text-xs font-semibold text-[var(--gemini-text)]">
              A
            </span>
          </button>

          {accountOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-11 z-50 w-60 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-2 shadow-xl"
            >
              <div className="px-2 py-1">
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
                  Theme
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--gemini-surface)] p-1">
                  {(
                    [
                      { id: "light", label: "Light", Icon: Sun },
                      { id: "dark", label: "Dark", Icon: Moon },
                      { id: "system", label: "Auto", Icon: Laptop },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTheme(id)}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors",
                        (theme ?? "dark") === id
                          ? "bg-[var(--gemini-surface-elevated)] text-[var(--gemini-text)] shadow-xs"
                          : "text-[var(--gemini-text-muted)] hover:text-[var(--gemini-text)]",
                      )}
                    >
                      <Icon className="size-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="my-1.5 border-t border-[var(--gemini-border)]/70" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountOpen(false);
                  onOpenSettings("instructions");
                }}
                className="flex w-full items-center rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
              >
                Saved info & shortcuts
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
