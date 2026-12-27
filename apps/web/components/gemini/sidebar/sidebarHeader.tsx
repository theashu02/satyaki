"use client";

import Link from "next/link";
import { PanelLeft, PanelLeftClose, Search, X } from "lucide-react";
import { buttonVariants } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/common";
import { SIDEBAR_HEADER_STYLES } from "@/css/sidebar.styles";
import { GeminiSparkleIcon } from "../geminiIcons";
import { TooltipIconButton } from "../shared/tooltipIconButton";

interface SidebarHeaderProps {
  expanded: boolean;
  isMobile: boolean;
  onNewChat: () => void;
  onOpenSearch: () => void;
  onToggleSidebar: () => void;
}

export function SidebarHeader({
  expanded,
  isMobile,
  onNewChat,
  onOpenSearch,
  onToggleSidebar,
}: SidebarHeaderProps) {
  const ToggleIcon = isMobile ? X : PanelLeftClose;
  const toggleLabel = isMobile ? "Close menu" : "Collapse sidebar";

  return (
    <div
      className={cn(
        SIDEBAR_HEADER_STYLES.root,
        expanded ? SIDEBAR_HEADER_STYLES.rootExpanded : SIDEBAR_HEADER_STYLES.rootCollapsed,
      )}
    >
      {expanded ? (
        <>
          <Link
            href={APP_ROUTES.chat}
            onClick={onNewChat}
            aria-label="Satyaki - new chat"
            className={cn(buttonVariants({ variant: "ghost" }), SIDEBAR_HEADER_STYLES.brandLink)}
          >
            <GeminiSparkleIcon className={SIDEBAR_HEADER_STYLES.brandIcon} />
            <span className={SIDEBAR_HEADER_STYLES.brandLabel}>Satyaki</span>
          </Link>

          <div className={SIDEBAR_HEADER_STYLES.actions}>
            <TooltipIconButton
              tooltip="Search chats (Ctrl+K)"
              tooltipSide="bottom"
              size="icon"
              onClick={onOpenSearch}
              aria-label="Search chats"
              className={SIDEBAR_HEADER_STYLES.iconBtn}
            >
              <Search className={SIDEBAR_HEADER_STYLES.searchIcon} />
            </TooltipIconButton>

            <TooltipIconButton
              tooltip={toggleLabel}
              tooltipSide="bottom"
              size="icon"
              onClick={onToggleSidebar}
              aria-label={toggleLabel}
              className={SIDEBAR_HEADER_STYLES.iconBtn}
            >
              <ToggleIcon className={SIDEBAR_HEADER_STYLES.toggleIcon} />
            </TooltipIconButton>
          </div>
        </>
      ) : (
        <TooltipIconButton
          tooltip="Open sidebar"
          tooltipSide="right"
          tooltipSideOffset={8}
          size="icon"
          onClick={onToggleSidebar}
          aria-label="Open sidebar"
          className={SIDEBAR_HEADER_STYLES.openBtn}
        >
          <GeminiSparkleIcon className={SIDEBAR_HEADER_STYLES.collapsedLogo} />
          <PanelLeft className={SIDEBAR_HEADER_STYLES.collapsedPanelIcon} />
        </TooltipIconButton>
      )}
    </div>
  );
}
