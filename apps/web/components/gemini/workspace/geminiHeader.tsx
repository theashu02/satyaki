"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { shallowEqual } from "react-redux";
import { ChevronDown, Code2, Menu, MessageCircleDashed } from "lucide-react";
import { Avatar, AvatarFallback } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@repo/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES, NON_CHAT_WORKSPACE_SEGMENTS } from "@/common/config/routes";
import { GEMINI_HEADER_STYLES } from "@/css/workspace.styles";
import {
  renameConversation,
  selectActiveConversationHeader,
  selectHasCanvasInActiveConversation,
  setMobileSidebarOpen,
  startNewChatThunk,
  toggleCanvasOpen,
  toggleTemporaryModeThunk,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ModelPickerMenu } from "../composer/modelPickerMenu";
import { TooltipIconButton } from "../shared/tooltipIconButton";

const ChatActionsMenuContent = dynamic(
  () => import("../shared/chatActionsMenu").then((mod) => mod.ChatActionsMenuContent),
  { ssr: false, loading: () => null },
);
const InlineRenameForm = dynamic(
  () => import("../shared/inlineRenameForm").then((mod) => mod.InlineRenameForm),
  { ssr: false, loading: () => null },
);
const SettingsPopoverBody = dynamic(
  () => import("../shared/settingsPopoverBody").then((mod) => mod.SettingsPopoverBody),
  { ssr: false, loading: () => null },
);

export function GeminiHeader() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const isChatRoute = segment === null || !NON_CHAT_WORKSPACE_SEGMENTS.has(segment);

  const activeConversation = useAppSelector(selectActiveConversationHeader, shallowEqual);
  const isTemporaryMode = useAppSelector((state) => state.workspaceUi.isTemporaryMode);
  const hasCanvasArtifact = useAppSelector(selectHasCanvasInActiveConversation);
  const isCanvasOpen = useAppSelector((state) => state.workspaceUi.isCanvasOpen);

  const [accountOpen, setAccountOpen] = useState(false);
  const [titleMenuOpen, setTitleMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);

  const visibleConversation = isChatRoute ? activeConversation : null;

  const handleToggleTemporary = () => {
    dispatch(toggleTemporaryModeThunk());
    if (segment !== null) router.push(APP_ROUTES.chat);
  };

  return (
    <header
      className={cn(
        GEMINI_HEADER_STYLES.header,
        isChatRoute ? GEMINI_HEADER_STYLES.headerOverlay : GEMINI_HEADER_STYLES.headerFlow,
      )}
    >
      <div className={GEMINI_HEADER_STYLES.left}>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => dispatch(setMobileSidebarOpen(true))}
          className={GEMINI_HEADER_STYLES.menuBtn}
        >
          <Menu className={GEMINI_HEADER_STYLES.menuIcon} />
        </Button>

        <div className={GEMINI_HEADER_STYLES.mobileBrandWrap}>
          <Link
            href={APP_ROUTES.chat}
            onClick={() => dispatch(startNewChatThunk())}
            className={GEMINI_HEADER_STYLES.mobileBrandLink}
          >
            <span className={GEMINI_HEADER_STYLES.mobileBrandText}>
              {visibleConversation ? visibleConversation.title : "Satyaki"}
            </span>
          </Link>
          {isChatRoute ? (
            <div className={GEMINI_HEADER_STYLES.mobilePickerWrap}>
              <ModelPickerMenu menuPlacement="down" />
            </div>
          ) : null}
        </div>

        {isTemporaryMode && segment === null ? (
          <Badge variant="outline" className={GEMINI_HEADER_STYLES.tempBadge}>
            <MessageCircleDashed className={GEMINI_HEADER_STYLES.tempBadgeIcon} />
            <span className={GEMINI_HEADER_STYLES.tempLabelDesktop}>Temporary chat</span>
            <span className={GEMINI_HEADER_STYLES.tempLabelMobile}>Temp</span>
          </Badge>
        ) : null}
      </div>

      {visibleConversation && !visibleConversation.isTemporary ? (
        <div className={GEMINI_HEADER_STYLES.center}>
          {isRenaming ? (
            <InlineRenameForm
              initialTitle={visibleConversation.title}
              ariaLabel="Rename active chat"
              inputClassName={GEMINI_HEADER_STYLES.renameInput}
              onCommit={(nextTitle) => {
                dispatch(renameConversation({ id: visibleConversation.id, title: nextTitle }));
                setIsRenaming(false);
              }}
              onCancel={() => setIsRenaming(false)}
            />
          ) : (
            <DropdownMenu open={titleMenuOpen} onOpenChange={setTitleMenuOpen}>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" className={GEMINI_HEADER_STYLES.titleBtn}>
                    <span className={GEMINI_HEADER_STYLES.titleText}>
                      {visibleConversation.title}
                    </span>
                    <ChevronDown className={GEMINI_HEADER_STYLES.chevronIcon} />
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

      <div className={GEMINI_HEADER_STYLES.right}>
        {isChatRoute && hasCanvasArtifact ? (
          <Button
            variant="ghost"
            onClick={() => dispatch(toggleCanvasOpen())}
            className={cn(
              GEMINI_HEADER_STYLES.canvasBtn,
              isCanvasOpen
                ? GEMINI_HEADER_STYLES.canvasBtnActive
                : GEMINI_HEADER_STYLES.canvasBtnIdle,
            )}
          >
            <Code2 className={GEMINI_HEADER_STYLES.canvasIcon} />
            <span className={GEMINI_HEADER_STYLES.tempLabelDesktop}>Canvas</span>
          </Button>
        ) : null}

        <TooltipIconButton
          tooltip={isTemporaryMode ? "Exit temporary chat" : "Turn on temporary chat"}
          tooltipSide="bottom"
          tooltipSideOffset={6}
          size="icon"
          onClick={handleToggleTemporary}
          className={cn(
            GEMINI_HEADER_STYLES.tempToggleBtn,
            isTemporaryMode
              ? GEMINI_HEADER_STYLES.tempToggleActive
              : GEMINI_HEADER_STYLES.tempToggleIdle,
          )}
        >
          <MessageCircleDashed className={GEMINI_HEADER_STYLES.tempToggleIcon} />
        </TooltipIconButton>

        <Popover open={accountOpen} onOpenChange={setAccountOpen}>
          <PopoverTrigger
            render={
              <button className={GEMINI_HEADER_STYLES.avatarBtn}>
                <Avatar className={GEMINI_HEADER_STYLES.avatar}>
                  <AvatarFallback className={GEMINI_HEADER_STYLES.avatarFallback}>A</AvatarFallback>
                </Avatar>
              </button>
            }
          />
          <PopoverContent align="end" sideOffset={8} className={GEMINI_HEADER_STYLES.popover}>
            {accountOpen ? (
              <SettingsPopoverBody compact onAfterSelect={() => setAccountOpen(false)} />
            ) : null}
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
