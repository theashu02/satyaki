"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { shallowEqual } from "react-redux";
import {
  ChevronDown,
  Code2,
  Grip,
  Menu,
  MessageCircleDashed,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@repo/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { GOOGLE_APPS_SHORTCUTS } from "@/lib/gemini/constants";
import { APP_ROUTES, NON_CHAT_WORKSPACE_SEGMENTS } from "@/lib/routes";
import { renameConversation } from "@/store/conversationsSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  selectActiveConversationHeader,
  selectHasCanvasInActiveConversation,
} from "@/store/selectors";
import {
  startNewChatThunk,
  toggleTemporaryModeThunk,
} from "@/store/workspaceThunks";
import {
  setMobileSidebarOpen,
  setSettingsTab,
  toggleCanvasOpen,
} from "@/store/workspaceUiSlice";
import { ArenaControlsPopover } from "./arena/arenaControlsPopover";
import { GeminiSparkleIcon } from "./geminiIcons";
import { ChatActionsMenuContent } from "./shared/chatActionsMenu";
import { InlineRenameForm } from "./shared/inlineRenameForm";
import { SettingsPopoverBody } from "./shared/settingsPopoverBody";
import { TooltipIconButton } from "./shared/tooltipIconButton";

export function GeminiHeader() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const isChatRoute =
    segment === null || !NON_CHAT_WORKSPACE_SEGMENTS.has(segment);

  const activeConversation = useAppSelector(
    selectActiveConversationHeader,
    shallowEqual,
  );
  const isTemporaryMode = useAppSelector(
    (state) => state.workspaceUi.isTemporaryMode,
  );
  const hasCanvasArtifact = useAppSelector(selectHasCanvasInActiveConversation);
  const isCanvasOpen = useAppSelector(
    (state) => state.workspaceUi.isCanvasOpen,
  );

  const [appsOpen, setAppsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);

  const visibleConversation = isChatRoute ? activeConversation : null;

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 px-3 sm:px-5">
      {/* Left section: mobile menu drawer button + brand/title + temporary chat badge */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => dispatch(setMobileSidebarOpen(true))}
          aria-label="Open sidebar"
          className="size-9.5 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text md:hidden"
        >
          <Menu className="size-5" />
        </Button>

        <Link
          href={APP_ROUTES.chat}
          onClick={() => dispatch(startNewChatThunk())}
          className="flex min-w-0 items-center gap-1.5 rounded-full px-1.5 py-1 text-[17px] font-medium tracking-[-0.02em] text-gemini-text transition-colors hover:bg-gemini-surface-hover md:hidden"
        >
          <GeminiSparkleIcon className="size-4.5 shrink-0" />
          <span className="max-w-28 truncate">
            {visibleConversation ? visibleConversation.title : "Satyaki"}
          </span>
        </Link>

        {isTemporaryMode && segment === null ? (
          <Badge
            variant="outline"
            className="h-7 gap-1.5 border-gemini-border bg-gemini-surface px-3 text-xs font-medium text-gemini-text-muted"
          >
            <MessageCircleDashed className="size-3.5" />
            <span className="hidden sm:inline">Temporary chat</span>
            <span className="sm:hidden">Temp</span>
          </Badge>
        ) : null}
      </div>

      {/* Center section: active chat title dropdown */}
      {visibleConversation && !visibleConversation.isTemporary ? (
        <div className="hidden min-w-0 max-w-85 md:block">
          {isRenaming ? (
            <InlineRenameForm
              initialTitle={visibleConversation.title}
              ariaLabel="Rename active chat"
              inputClassName="w-60 px-3.5 text-center text-sm"
              onCommit={(nextTitle) => {
                dispatch(
                  renameConversation({
                    id: visibleConversation.id,
                    title: nextTitle,
                  }),
                );
                setIsRenaming(false);
              }}
              onCancel={() => setIsRenaming(false)}
            />
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 max-w-full gap-1.5 rounded-full px-3 text-sm font-medium text-gemini-text hover:bg-gemini-surface-hover"
                  >
                    <span className="truncate">{visibleConversation.title}</span>
                    <ChevronDown className="size-4 shrink-0 text-gemini-text-subtle" />
                  </Button>
                }
              />
              <ChatActionsMenuContent
                conversationId={visibleConversation.id}
                align="center"
                pinned={visibleConversation.pinned}
                onStartRename={() => setIsRenaming(true)}
              />
            </DropdownMenu>
          )}
        </div>
      ) : null}

      {/* Right section: Arena Controls, Canvas toggle, Temporary chat, Google Apps 9-dots, Mobile Avatar */}
      <div className="flex shrink-0 items-center gap-1.5">
        <ArenaControlsPopover />

        {isChatRoute && hasCanvasArtifact ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => dispatch(toggleCanvasOpen())}
            className={cn(
              "h-9 gap-1.5 rounded-full px-3 text-xs font-medium",
              isCanvasOpen
                ? "bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active"
                : "bg-gemini-surface text-gemini-text hover:bg-gemini-surface-hover",
            )}
          >
            <Code2 className="size-4" />
            <span className="hidden sm:inline">Canvas</span>
          </Button>
        ) : null}

        <TooltipIconButton
          tooltip={
            isTemporaryMode ? "Exit temporary chat" : "Turn on temporary chat"
          }
          tooltipSide="bottom"
          tooltipSideOffset={6}
          size="icon"
          onClick={() => {
            dispatch(toggleTemporaryModeThunk());
            if (segment !== null) {
              router.push(APP_ROUTES.chat);
            }
          }}
          aria-label="Turn on temporary chat"
          aria-pressed={isTemporaryMode}
          className={cn(
            "size-10 rounded-full",
            isTemporaryMode
              ? "bg-gemini-surface-active text-gemini-surface-active-fg"
              : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
          )}
        >
          <MessageCircleDashed className="size-4.75" />
        </TooltipIconButton>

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
                      className="size-10 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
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
            className="w-72 rounded-3xl border border-gemini-border bg-gemini-surface-elevated p-3 shadow-2xl ring-0"
          >
            <div className="grid grid-cols-3 gap-1.5">
              {GOOGLE_APPS_SHORTCUTS.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => {
                    setAppsOpen(false);
                    dispatch(setSettingsTab("apps"));
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition-colors hover:bg-gemini-surface-hover"
                >
                  <span
                    className="flex size-9 items-center justify-center rounded-full text-xs font-semibold text-gemini-on-brand"
                    style={{ backgroundColor: app.color }}
                  >
                    {app.label.slice(0, 1)}
                  </span>
                  <span className="text-xs text-gemini-text">{app.label}</span>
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
                className="gemini-avatar-ring flex size-9 items-center justify-center rounded-full p-[1.5px] md:hidden"
              >
                <Avatar className="size-full after:border-0">
                  <AvatarFallback className="bg-gemini-bg text-xs font-semibold text-gemini-text">
                    A
                  </AvatarFallback>
                </Avatar>
              </button>
            }
          />
          <PopoverContent
            align="end"
            sideOffset={8}
            className="w-60 gap-1 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-2 shadow-2xl ring-0"
          >
            <SettingsPopoverBody
              compact
              onAfterSelect={() => setAccountOpen(false)}
            />
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
