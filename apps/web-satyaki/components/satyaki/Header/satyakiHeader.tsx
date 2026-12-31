"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { ChevronDown, Code2, Menu, MessageCircleDashed } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@repo/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { cn } from "@repo/ui/utils";
import { SATYAKI_HEADER_STYLES } from "@/css/workspace.styles";
import { useConversationById, useRenameChatMutation } from "@/hooks/queries/chats";
import { useActiveConversationId } from "@/hooks/useActiveConversationId";
import { APP_ROUTES, NON_CHAT_WORKSPACE_SEGMENTS } from "@/lib/routes";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { ChatActionsMenuContent } from "../shared/chatActionsMenu";
import { InlineRenameForm } from "../shared/inlineRenameForm";
import { SettingsPopoverBody } from "../shared/settingsPopoverBody";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import { UserAvatar } from "../shared/userAvatar";
import { ModelPickerMenu } from "../shared/modelPickerMenu";

export function SatyakiHeader() {
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const isChatRoute = segment === null || !NON_CHAT_WORKSPACE_SEGMENTS.has(segment);

  const activeConversationId = useActiveConversationId();
  const activeConversation = useConversationById(isChatRoute ? activeConversationId : null);
  const renameChat = useRenameChatMutation();

  const isTemporaryMode = useWorkspaceStore((state) => state.isTemporaryMode);
  const isCanvasOpen = useWorkspaceStore((state) => state.isCanvasOpen);
  const setMobileSidebarOpen = useWorkspaceStore((state) => state.setMobileSidebarOpen);
  const toggleCanvasOpen = useWorkspaceStore((state) => state.toggleCanvasOpen);
  const toggleTemporaryMode = useWorkspaceStore((state) => state.toggleTemporaryMode);

  const [accountOpen, setAccountOpen] = useState(false);
  const [titleMenuOpen, setTitleMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);

  const handleToggleTemporary = () => {
    toggleTemporaryMode();
    if (segment !== null) router.push(APP_ROUTES.chat);
  };

  return (
    <header
      className={cn(
        SATYAKI_HEADER_STYLES.header,
        isChatRoute ? SATYAKI_HEADER_STYLES.headerOverlay : SATYAKI_HEADER_STYLES.headerFlow,
      )}
    >
      <div className={SATYAKI_HEADER_STYLES.left}>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileSidebarOpen(true)}
          className={SATYAKI_HEADER_STYLES.menuBtn}
        >
          <Menu className={SATYAKI_HEADER_STYLES.menuIcon} />
        </Button>

        <div className={SATYAKI_HEADER_STYLES.mobileBrandWrap}>
          <Link href={APP_ROUTES.chat} className={SATYAKI_HEADER_STYLES.mobileBrandLink}>
            {activeConversation ? activeConversation.title : "Satyaki"}
          </Link>
          {isChatRoute ? (
            <ModelPickerMenu menuPlacement="down" className={SATYAKI_HEADER_STYLES.mobilePicker} />
          ) : null}
        </div>

        {isTemporaryMode && segment === null ? (
          <Badge variant="outline" className={SATYAKI_HEADER_STYLES.tempBadge}>
            <MessageCircleDashed className={SATYAKI_HEADER_STYLES.tempBadgeIcon} />
            <span className={SATYAKI_HEADER_STYLES.tempLabelDesktop}>Temporary chat</span>
            <span className={SATYAKI_HEADER_STYLES.tempLabelMobile}>Temp</span>
          </Badge>
        ) : null}
      </div>

      {activeConversation ? (
        <div className={SATYAKI_HEADER_STYLES.center}>
          {isRenaming ? (
            <InlineRenameForm
              initialTitle={activeConversation.title}
              inputClassName={SATYAKI_HEADER_STYLES.renameInput}
              onCommit={(nextTitle) => {
                renameChat.mutate({ id: activeConversation.id, title: nextTitle });
                setIsRenaming(false);
              }}
              onCancel={() => setIsRenaming(false)}
            />
          ) : (
            <DropdownMenu open={titleMenuOpen} onOpenChange={setTitleMenuOpen}>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" className={SATYAKI_HEADER_STYLES.titleBtn}>
                    <span className={SATYAKI_HEADER_STYLES.titleText}>
                      {activeConversation.title}
                    </span>
                    <ChevronDown className={SATYAKI_HEADER_STYLES.chevronIcon} />
                  </Button>
                }
              />
              {titleMenuOpen ? (
                <ChatActionsMenuContent
                  conversationId={activeConversation.id}
                  align="center"
                  pinned={activeConversation.pinned}
                  onStartRename={() => setIsRenaming(true)}
                />
              ) : null}
            </DropdownMenu>
          )}
        </div>
      ) : null}

      <div className={SATYAKI_HEADER_STYLES.right}>
        {isChatRoute && activeConversation?.hasCanvasArtifact ? (
          <Button
            variant="ghost"
            onClick={toggleCanvasOpen}
            className={cn(
              SATYAKI_HEADER_STYLES.canvasBtn,
              isCanvasOpen
                ? SATYAKI_HEADER_STYLES.canvasBtnActive
                : SATYAKI_HEADER_STYLES.canvasBtnIdle,
            )}
          >
            <Code2 className={SATYAKI_HEADER_STYLES.canvasIcon} />
            <span className={SATYAKI_HEADER_STYLES.tempLabelDesktop}>Canvas</span>
          </Button>
        ) : null}

        <TooltipIconButton
          tooltip={isTemporaryMode ? "Exit temporary chat" : "Turn on temporary chat"}
          tooltipSide="bottom"
          tooltipSideOffset={6}
          size="icon"
          onClick={handleToggleTemporary}
          className={cn(
            SATYAKI_HEADER_STYLES.tempToggleBtn,
            isTemporaryMode
              ? SATYAKI_HEADER_STYLES.tempToggleActive
              : SATYAKI_HEADER_STYLES.tempToggleIdle,
          )}
        >
          <MessageCircleDashed className={SATYAKI_HEADER_STYLES.tempToggleIcon} />
        </TooltipIconButton>

        <Popover open={accountOpen} onOpenChange={setAccountOpen}>
          <PopoverTrigger
            render={
              <button className={SATYAKI_HEADER_STYLES.avatarBtn}>
                <UserAvatar
                  className={SATYAKI_HEADER_STYLES.avatar}
                  fallbackClassName={SATYAKI_HEADER_STYLES.avatarFallback}
                />
              </button>
            }
          />
          <PopoverContent align="end" sideOffset={8} className={SATYAKI_HEADER_STYLES.popover}>
            {accountOpen ? (
              <SettingsPopoverBody compact onAfterSelect={() => setAccountOpen(false)} />
            ) : null}
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
