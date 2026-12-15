"use client";

import Link from "next/link";
import { PanelLeft, PanelLeftClose, Search, X } from "lucide-react";
import { buttonVariants } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/common";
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
  return (
    <div
      className={cn(
        "flex shrink-0 items-center",
        expanded ? "h-14 justify-between px-3" : "h-12 justify-center px-1.5",
      )}
    >
      {expanded ? (
        <>
          <Link
            href={APP_ROUTES.chat}
            onClick={onNewChat}
            aria-label="Satyaki - new chat"
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "h-auto gap-2.5 rounded-full px-2 py-1.5 font-normal hover:bg-gemini-surface-hover",
            )}
          >
            <GeminiSparkleIcon className="size-6" />
            <span className="text-[19px] font-medium tracking-[-0.02em] text-gemini-text">
              Satyaki
            </span>
          </Link>

          <div className="flex items-center gap-0.5">
            <TooltipIconButton
              tooltip="Search chats (Ctrl+K)"
              tooltipSide="bottom"
              size="icon"
              onClick={onOpenSearch}
              aria-label="Search chats"
              className="size-9 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              <Search className="size-4.5" />
            </TooltipIconButton>

            <TooltipIconButton
              tooltip={isMobile ? "Close menu" : "Collapse sidebar"}
              tooltipSide="bottom"
              size="icon"
              onClick={onToggleSidebar}
              aria-label={isMobile ? "Close menu" : "Collapse sidebar"}
              className="size-9 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              {isMobile ? (
                <X className="size-4.75" />
              ) : (
                <PanelLeftClose className="size-4.75" />
              )}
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
          className="group relative size-8 rounded-xl hover:bg-gemini-surface-hover"
        >
          <GeminiSparkleIcon className="size-7 transition-opacity duration-150 group-hover:opacity-0 motion-reduce:transition-none" />
          <PanelLeft className="absolute size-4 text-gemini-text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none" />
        </TooltipIconButton>
      )}
    </div>
  );
}
