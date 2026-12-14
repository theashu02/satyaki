"use client";

import Link from "next/link";
import { BookMarked, MoreHorizontal, Sparkles } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/common/config/routes";
import { GemIcon } from "../geminiIcons";
import { SidebarRailButton } from "./sidebarRailButton";

interface SidebarMoreSectionProps {
  segment: string | null;
  onNavigate: () => void;
  onOpenConnectedApps: () => void;
}

export function SidebarMoreSection({
  segment,
  onNavigate,
  onOpenConnectedApps,
}: SidebarMoreSectionProps) {
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              aria-label="More"
              className={cn(
                "h-9 w-full justify-start gap-3 rounded-full px-3 text-[13.5px] font-normal",
                segment === "gems"
                  ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                  : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
              )}
            >
              <MoreHorizontal className="size-4.5 shrink-0" />
              <span className="truncate">More</span>
            </Button>
          }
        />
        <DropdownMenuContent
          side="bottom"
          align="start"
          className="w-52 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
        >
          <DropdownMenuItem
            render={
              <Link href={APP_ROUTES.gems} onClick={onNavigate} />
            }
            className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
          >
            <GemIcon className="size-4 text-gemini-text-muted" />
            <span>Gems</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={onOpenConnectedApps}
            className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
          >
            <Sparkles className="size-4 text-gemini-text-muted" />
            <span>Connected apps</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="mt-4 pt-1">
        <p className="px-3 pb-1 text-xs font-medium text-gemini-text-subtle">
          Notebooks
        </p>
        <SidebarRailButton
          label="Notebooks"
          href={APP_ROUTES.notebooks}
          active={segment === "notebooks"}
          expanded
          onClick={onNavigate}
          icon={<BookMarked className="size-4.5 shrink-0" />}
        />
      </div>
    </>
  );
}
