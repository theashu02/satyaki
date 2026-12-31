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
import { SIDEBAR_MORE_SECTION_STYLES } from "@/css/sidebar.styles";
import { APP_ROUTES } from "@/lib/routes";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { GemIcon } from "../workspace/satyakiIcons";
import { SidebarRailButton } from "./sidebarRailButton";

interface SidebarMoreSectionProps {
  segment: string | null;
  onNavigate: () => void;
}

export function SidebarMoreSection({ segment, onNavigate }: SidebarMoreSectionProps) {
  const setSettingsTab = useWorkspaceStore((state) => state.setSettingsTab);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              className={cn(
                SIDEBAR_MORE_SECTION_STYLES.trigger,
                segment === "gems"
                  ? SIDEBAR_MORE_SECTION_STYLES.triggerActive
                  : SIDEBAR_MORE_SECTION_STYLES.triggerIdle,
              )}
            >
              <MoreHorizontal className={SIDEBAR_MORE_SECTION_STYLES.moreIcon} />
              <span className={SIDEBAR_MORE_SECTION_STYLES.label}>More</span>
            </Button>
          }
        />
        <DropdownMenuContent
          side="bottom"
          align="start"
          className={SIDEBAR_MORE_SECTION_STYLES.menuContent}
        >
          <DropdownMenuItem
            render={<Link href={APP_ROUTES.gems} onClick={onNavigate} />}
            className={SIDEBAR_MORE_SECTION_STYLES.menuItem}
          >
            <GemIcon className={SIDEBAR_MORE_SECTION_STYLES.menuIcon} />
            <span>Gems</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              onNavigate();
              setSettingsTab("apps");
            }}
            className={SIDEBAR_MORE_SECTION_STYLES.menuItem}
          >
            <Sparkles className={SIDEBAR_MORE_SECTION_STYLES.menuIcon} />
            <span>Connected apps</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className={SIDEBAR_MORE_SECTION_STYLES.notebooksWrap}>
        <p className={SIDEBAR_MORE_SECTION_STYLES.notebooksLabel}>Notebooks</p>
        <SidebarRailButton
          label="Notebooks"
          href={APP_ROUTES.notebooks}
          active={segment === "notebooks"}
          expanded
          onClick={onNavigate}
          icon={<BookMarked className={SIDEBAR_MORE_SECTION_STYLES.moreIcon} />}
        />
      </div>
    </>
  );
}
