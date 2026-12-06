"use client";

import { useState } from "react";
import {
  ChevronDown,
  Code2,
  Grip,
  MessageCircleDashed,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@repo/ui/dropdown-menu";
import { Input } from "@repo/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Separator } from "@repo/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { GOOGLE_APPS_SHORTCUTS } from "@/lib/gemini/constants";
import type { GeminiConversation } from "@/types/gemini";
import { GeminiSparkleIcon } from "./gemini-icons";
import { ChatActionsMenuContent } from "./shared/chat-actions-menu";
import { ThemeSwitcher } from "./shared/theme-switcher";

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
  const [appsOpen, setAppsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

  const submitRename = () => {
    if (activeConversation && draftTitle.trim()) {
      onRenameConversation(activeConversation.id, draftTitle.trim());
    }
    setIsRenaming(false);
  };

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 px-3 sm:px-5">
      {/* Left section: mobile sparkle button + optional temporary badge */}
      <div className="flex min-w-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMobileSidebar}
          aria-label="Open sidebar"
          className="size-10 rounded-full hover:bg-[var(--gemini-surface-hover)] md:hidden"
        >
          <GeminiSparkleIcon className="size-6" />
        </Button>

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
          <Badge
            variant="outline"
            className="h-7 gap-1.5 border-[var(--gemini-border)] bg-[var(--gemini-surface)] px-3 text-xs font-medium text-[var(--gemini-text-muted)]"
          >
            <MessageCircleDashed className="size-3.5" />
            <span>Temporary chat</span>
          </Badge>
        ) : null}
      </div>

      {/* Center section: active chat title dropdown */}
      {activeConversation && !activeConversation.isTemporary ? (
        <div className="hidden min-w-0 max-w-[340px] md:block">
          {isRenaming ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitRename();
              }}
            >
              <Input
                autoFocus
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                onBlur={submitRename}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setIsRenaming(false);
                }}
                aria-label="Rename active chat"
                className="h-8 w-60 rounded-full border-[var(--gemini-accent)] bg-[var(--gemini-bg)] px-3.5 text-center text-sm focus-visible:ring-0"
              />
            </form>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 max-w-full gap-1.5 rounded-full px-3 text-sm font-medium text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
                  >
                    <span className="truncate">{activeConversation.title}</span>
                    <ChevronDown className="size-4 shrink-0 text-[var(--gemini-text-subtle)]" />
                  </Button>
                }
              />
              <ChatActionsMenuContent
                align="center"
                pinned={activeConversation.pinned}
                onTogglePin={() => onPinConversation(activeConversation.id)}
                onStartRename={() => {
                  setDraftTitle(activeConversation.title);
                  setIsRenaming(true);
                }}
                onDelete={() => onDeleteConversation(activeConversation.id)}
              />
            </DropdownMenu>
          )}
        </div>
      ) : null}

      {/* Right section: Canvas toggle, Temporary chat, Google Apps 9-dots, Mobile Avatar */}
      <div className="flex shrink-0 items-center gap-1.5">
        {hasCanvasArtifact ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onToggleCanvas}
            className={cn(
              "h-9 gap-1.5 rounded-full px-3 text-xs font-medium",
              isCanvasOpen
                ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)] hover:bg-[var(--gemini-surface-active)]"
                : "bg-[var(--gemini-surface)] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]",
            )}
          >
            <Code2 className="size-4" />
            <span className="hidden sm:inline">Canvas</span>
          </Button>
        ) : null}

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onToggleTemporary}
                aria-label="Turn on temporary chat"
                aria-pressed={isTemporaryMode}
                className={cn(
                  "size-10 rounded-full",
                  isTemporaryMode
                    ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                    : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                )}
              >
                <MessageCircleDashed className="size-[19px]" />
              </Button>
            }
          />
          <TooltipContent side="bottom" sideOffset={6}>
            {isTemporaryMode
              ? "Exit temporary chat"
              : "Turn on temporary chat"}
          </TooltipContent>
        </Tooltip>

        {/* Google Apps 9-dots launcher */}
        <Popover open={appsOpen} onOpenChange={setAppsOpen}>
          <Tooltip>
            <TooltipTrigger
              render={
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Google apps"
                      className="size-10 rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
                    >
                      <Grip className="size-5" />
                    </Button>
                  }
                />
              }
            />
            <TooltipContent side="bottom" sideOffset={6}>
              Google apps
            </TooltipContent>
          </Tooltip>
          <PopoverContent
            align="end"
            sideOffset={8}
            className="w-72 rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-3 shadow-2xl ring-0"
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
          </PopoverContent>
        </Popover>

        {/* Mobile account avatar */}
        <Popover open={accountOpen} onOpenChange={setAccountOpen}>
          <PopoverTrigger
            render={
              <button
                type="button"
                aria-label="Google Account"
                className="flex size-9 items-center justify-center rounded-full p-[1.5px] md:hidden"
                style={{
                  background:
                    "conic-gradient(#ea4335 0deg 90deg, #4285f4 90deg 210deg, #34a853 210deg 300deg, #fbbc05 300deg 360deg)",
                }}
              >
                <Avatar className="size-full after:border-0">
                  <AvatarFallback className="bg-[var(--gemini-bg)] text-xs font-semibold text-[var(--gemini-text)]">
                    A
                  </AvatarFallback>
                </Avatar>
              </button>
            }
          />
          <PopoverContent
            align="end"
            sideOffset={8}
            className="w-60 gap-1 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-2 shadow-2xl ring-0"
          >
            <ThemeSwitcher />
            <Separator className="my-1 bg-[var(--gemini-border)]/70" />
            <button
              type="button"
              onClick={() => {
                setAccountOpen(false);
                onOpenSettings("instructions");
              }}
              className="flex w-full items-center rounded-xl px-3 py-2 text-left text-[13px] text-[var(--gemini-text)] hover:bg-[var(--gemini-surface-hover)]"
            >
              Saved info & shortcuts
            </button>
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
