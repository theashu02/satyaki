"use client";

import { useRef, useState } from "react";
import {
  ChevronDown,
  Code2,
  Laptop,
  Menu,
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
import type { GeminiConversation, GeminiModelId } from "@/types/gemini";
import { GeminiSparkleIcon } from "./gemini-icons";

interface GeminiHeaderProps {
  activeConversation: GeminiConversation | null;
  selectedModel: GeminiModelId;
  isTemporaryMode: boolean;
  hasCanvasArtifact: boolean;
  isCanvasOpen: boolean;
  onOpenMobileSidebar: () => void;
  onNewChat: () => void;
  onToggleCanvas: () => void;
  onPinConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenUpgradeModal: () => void;
  onOpenSettings: (tab: "instructions" | "apps" | "shortcuts") => void;
}

export function GeminiHeader({
  activeConversation,
  selectedModel,
  isTemporaryMode,
  hasCanvasArtifact,
  isCanvasOpen,
  onOpenMobileSidebar,
  onNewChat,
  onToggleCanvas,
  onPinConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenUpgradeModal,
  onOpenSettings,
}: GeminiHeaderProps) {
  const { theme, setTheme } = useTheme();
  const [titleMenuOpen, setTitleMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

  const titleMenuRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useDismissable(titleMenuRef, titleMenuOpen, () => setTitleMenuOpen(false));
  useDismissable(accountRef, accountOpen, () => setAccountOpen(false));

  const submitRename = () => {
    if (activeConversation && draftTitle.trim()) {
      onRenameConversation(activeConversation.id, draftTitle.trim());
    }
    setIsRenaming(false);
  };

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 px-3 sm:h-16 sm:px-5">
      {/* Left: Mobile hamburger + Gemini brand */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open menu"
          className="flex size-10 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)] md:hidden"
        >
          <Menu className="size-5" />
        </button>

        <button
          type="button"
          onClick={onNewChat}
          className="flex items-center gap-2 rounded-xl px-2 py-1 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
        >
          <span className="text-[20px] font-medium tracking-[-0.02em] text-[var(--gemini-text-muted)]">
            Gemini
          </span>
          {selectedModel === "pro" ? (
            <span className="rounded-md bg-[var(--gemini-surface)] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[var(--gemini-accent)]">
              PRO
            </span>
          ) : null}
        </button>

        {isTemporaryMode ? (
          <span className="hidden items-center gap-1.5 rounded-full border border-[var(--gemini-border)] bg-[var(--gemini-surface)] px-2.5 py-1 text-xs font-medium text-[var(--gemini-text-muted)] sm:inline-flex">
            <MessageCircleDashed className="size-3.5" />
            <span>Temporary chat</span>
          </span>
        ) : null}
      </div>

      {/* Center: Active chat title dropdown */}
      {activeConversation && !activeConversation.isTemporary ? (
        <div
          ref={titleMenuRef}
          className="relative hidden min-w-0 max-w-[320px] md:block"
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
                className="h-8 w-56 rounded-full border border-[var(--gemini-accent)] bg-[var(--gemini-bg)] px-3.5 text-center text-sm text-[var(--gemini-text)] outline-none"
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

      {/* Right: Canvas button, Upgrade pill, Profile Avatar */}
      <div className="flex shrink-0 items-center gap-2">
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

        <button
          type="button"
          onClick={onOpenUpgradeModal}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--gemini-surface)] px-3 text-xs font-medium text-[var(--gemini-text)] transition-colors hover:bg-[var(--gemini-surface-hover)] sm:px-3.5"
        >
          <GeminiSparkleIcon className="size-4" />
          <span className="hidden sm:inline">Upgrade to Google AI Pro</span>
          <span className="sm:hidden">Upgrade</span>
        </button>

        <div ref={accountRef} className="relative">
          <button
            type="button"
            onClick={() => setAccountOpen((prev) => !prev)}
            aria-label="Account and appearance"
            className="flex size-9 items-center justify-center rounded-full p-[2px] transition-transform hover:scale-105"
            style={{
              background:
                "conic-gradient(#ea4335 0deg 90deg, #4285f4 90deg 210deg, #34a853 210deg 300deg, #fbbc05 300deg 360deg)",
            }}
          >
            <span className="flex size-full items-center justify-center rounded-full bg-[var(--gemini-bg)] text-xs font-semibold text-[var(--gemini-text)]">
              S
            </span>
          </button>

          {accountOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-11 z-50 w-64 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-2 shadow-xl"
            >
              <div className="flex items-center gap-3 px-2.5 py-2">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--gemini-accent)] text-sm font-semibold text-[var(--gemini-accent-fg)]">
                  S
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--gemini-text)]">
                    Satyaki Workspace
                  </p>
                  <p className="truncate text-xs text-[var(--gemini-text-subtle)]">
                    Gemini Web Interface
                  </p>
                </div>
              </div>

              <div className="my-1.5 border-t border-[var(--gemini-border)]/70" />

              <div className="px-2 py-1">
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
                  Appearance
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--gemini-surface)] p-1">
                  {(
                    [
                      { id: "light", label: "Light", Icon: Sun },
                      { id: "dark", label: "Dark", Icon: Moon },
                      { id: "system", label: "System", Icon: Laptop },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTheme(id)}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors",
                        (theme ?? "system") === id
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
                Saved info & instructions
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountOpen(false);
                  onOpenSettings("shortcuts");
                }}
                className="flex w-full items-center rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
              >
                Keyboard shortcuts
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
