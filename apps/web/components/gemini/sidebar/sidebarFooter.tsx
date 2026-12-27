"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Settings } from "lucide-react";
import { Avatar, AvatarFallback } from "@repo/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { SIDEBAR_FOOTER_STYLES } from "@/css/sidebar.styles";
import { TooltipIconButton } from "../shared/tooltipIconButton";

const SettingsPopoverBody = dynamic(
  () => import("../shared/settingsPopoverBody").then((mod) => mod.SettingsPopoverBody),
  { ssr: false, loading: () => null },
);

export function SidebarFooter({ expanded }: { expanded: boolean }) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const settingsButton = (
    <TooltipIconButton
      tooltip="Settings"
      tooltipSide="right"
      tooltipSideOffset={8}
      size="icon"
      aria-label="Settings"
      onClick={() => setSettingsOpen((prev) => !prev)}
      className={
        expanded
          ? SIDEBAR_FOOTER_STYLES.settingsBtnExpanded
          : SIDEBAR_FOOTER_STYLES.settingsBtnCollapsed
      }
    >
      <Settings
        className={
          expanded
            ? SIDEBAR_FOOTER_STYLES.settingsIconExpanded
            : SIDEBAR_FOOTER_STYLES.settingsIconCollapsed
        }
      />
    </TooltipIconButton>
  );

  return (
    <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
      <div
        className={cn(
          SIDEBAR_FOOTER_STYLES.root,
          expanded ? SIDEBAR_FOOTER_STYLES.rootExpanded : SIDEBAR_FOOTER_STYLES.rootCollapsed,
        )}
      >
        {!expanded ? settingsButton : null}

        <Tooltip>
          <TooltipTrigger
            render={
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    aria-label="Workspace Account"
                    className={cn(
                      SIDEBAR_FOOTER_STYLES.accountBtn,
                      expanded
                        ? SIDEBAR_FOOTER_STYLES.accountBtnExpanded
                        : SIDEBAR_FOOTER_STYLES.accountBtnCollapsed,
                    )}
                  >
                    <span
                      className={cn(
                        SIDEBAR_FOOTER_STYLES.avatarRing,
                        expanded
                          ? SIDEBAR_FOOTER_STYLES.avatarRingExpanded
                          : SIDEBAR_FOOTER_STYLES.avatarRingCollapsed,
                      )}
                    >
                      <Avatar className={SIDEBAR_FOOTER_STYLES.avatar}>
                        <AvatarFallback className={SIDEBAR_FOOTER_STYLES.avatarFallback}>
                          A
                        </AvatarFallback>
                      </Avatar>
                    </span>
                    {expanded ? (
                      <span className={SIDEBAR_FOOTER_STYLES.accountText}>
                        <span className={SIDEBAR_FOOTER_STYLES.accountTitle}>Workspace</span>
                        <span className={SIDEBAR_FOOTER_STYLES.accountSubtitle}>Satyaki AI</span>
                      </span>
                    ) : null}
                  </button>
                }
              />
            }
          />
          <TooltipContent side="right" sideOffset={8}>
            Workspace Account
          </TooltipContent>
        </Tooltip>

        {expanded ? settingsButton : null}
      </div>

      <PopoverContent
        side={expanded ? "top" : "right"}
        align="start"
        sideOffset={8}
        className={SIDEBAR_FOOTER_STYLES.popover}
      >
        {settingsOpen ? <SettingsPopoverBody onAfterSelect={() => setSettingsOpen(false)} /> : null}
      </PopoverContent>
    </Popover>
  );
}
