"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { shallowEqual } from "react-redux";
import {
  ChevronDown,
  Code2,
  Menu,
  MessageCircleDashed,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@repo/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { cn } from "@repo/ui/utils";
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
  toggleCanvasOpen,
} from "@/store/workspaceUiSlice";
import { ArenaControlsPopover } from "./arena/arenaControlsPopover";
import { ModelPickerMenu } from "./composer/modelPickerMenu";
import { TooltipIconButton } from "./shared/tooltipIconButton";

const ChatActionsMenuContent = dynamic(
  () =>
    import("./shared/chatActionsMenu").then(
      (mod) => mod.ChatActionsMenuContent,
    ),
  { ssr: false, loading: () => null },
);

const InlineRenameForm = dynamic(
  () =>
    import("./shared/inlineRenameForm").then((mod) => mod.InlineRenameForm),
  { ssr: false, loading: () => null },
);

const SettingsPopoverBody = dynamic(
  () =>
    import("./shared/settingsPopoverBody").then(
      (mod) => mod.SettingsPopoverBody,
    ),
  { ssr: false, loading: () => null },
);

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

  const [accountOpen, setAccountOpen] = useState(false);
  const [titleMenuOpen, setTitleMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);

  const visibleConversation = isChatRoute ? activeConversation : null;

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 px-3 sm:px-5">
      {/* Left section: mobile menu drawer button + brand/model switcher + temporary chat badge */}
      <div className="flex min-w-0 items-center gap-1 sm:gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => dispatch(setMobileSidebarOpen(true))}
          aria-label="Open sidebar"
          className="size-10 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text md:hidden"
        >
          <Menu className="size-5" />
        </Button>

        <div className="flex min-w-0 items-center gap-0.5 md:hidden">
          <Link
            href={APP_ROUTES.chat}
            onClick={() => dispatch(startNewChatThunk())}
            className="flex min-w-0 items-center rounded-full px-1.5 py-1 text-[17px] font-medium tracking-[-0.02em] text-gemini-text transition-colors hover:bg-gemini-surface-hover"
          >
            <span className="max-w-28 truncate">
              {visibleConversation ? visibleConversation.title : "Satyaki"}
            </span>
          </Link>
          {!visibleConversation ? (
            <ModelPickerMenu menuPlacement="down" />
          ) : null}
        </div>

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
            <DropdownMenu open={titleMenuOpen} onOpenChange={setTitleMenuOpen}>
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
              {titleMenuOpen ? (
                <ChatActionsMenuContent
                  conversationId={visibleConversation.id}
                  align="center"
                  pinned={visibleConversation.pinned}
                  onStartRename={() => setIsRenaming(true)}
                />
              ) : null}
            </DropdownMenu>
          )}
        </div>
      ) : null}

      {/* Right section: calm Gemini-style minimal actions */}
      <div className="flex shrink-0 items-center gap-1">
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

        <div className="hidden sm:block">
          <ArenaControlsPopover />
        </div>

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
            "size-9.5 rounded-full",
            isTemporaryMode
              ? "bg-gemini-surface-active text-gemini-surface-active-fg"
              : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
          )}
        >
          <MessageCircleDashed className="size-4.75" />
        </TooltipIconButton>

        {/* Mobile account avatar */}
        <Popover open={accountOpen} onOpenChange={setAccountOpen}>
          <PopoverTrigger
            render={
              <button
                type="button"
                aria-label="Workspace Account"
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
            {accountOpen ? (
              <SettingsPopoverBody
                compact
                onAfterSelect={() => setAccountOpen(false)}
              />
            ) : null}
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
