"use client";

import { useState, type ReactElement } from "react";
import { Settings } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { SIDEBAR_FOOTER_STYLES } from "@/css/sidebar.styles";
import { useCurrentUserQuery } from "@/hooks/queries/useCurrentUserQuery";
import { SettingsPopoverBody } from "../shared/settingsPopoverBody";
import { UserAvatar } from "../shared/userAvatar";

function FooterSettingsPopover({
  expanded,
  trigger,
  tooltip,
}: {
  expanded: boolean;
  trigger: ReactElement;
  tooltip: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger render={<PopoverTrigger render={trigger} />} />
        <TooltipContent side="right" sideOffset={8}>
          {tooltip}
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        side={expanded ? "top" : "right"}
        align="start"
        sideOffset={8}
        className={SIDEBAR_FOOTER_STYLES.popover}
      >
        {open ? <SettingsPopoverBody onAfterSelect={() => setOpen(false)} /> : null}
      </PopoverContent>
    </Popover>
  );
}

export function SidebarFooter({ expanded }: { expanded: boolean }) {
  const { data: user } = useCurrentUserQuery();
  const accountTitle = user?.name?.trim() || user?.email || "Workspace";
  const accountSubtitle = user?.name?.trim() ? user.email : "Satyaki AI";

  const settingsButton = (
    <FooterSettingsPopover
      expanded={expanded}
      tooltip="Settings"
      trigger={
        <Button
          variant="ghost"
          size="icon"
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
        </Button>
      }
    />
  );

  return (
    <div
      className={cn(
        SIDEBAR_FOOTER_STYLES.root,
        expanded ? SIDEBAR_FOOTER_STYLES.rootExpanded : SIDEBAR_FOOTER_STYLES.rootCollapsed,
      )}
    >
      {!expanded ? settingsButton : null}

      <FooterSettingsPopover
        expanded={expanded}
        tooltip="Workspace Account"
        trigger={
          <button
            className={cn(
              SIDEBAR_FOOTER_STYLES.accountBtn,
              expanded
                ? SIDEBAR_FOOTER_STYLES.accountBtnExpanded
                : SIDEBAR_FOOTER_STYLES.accountBtnCollapsed,
            )}
          >
            <UserAvatar
              className={
                expanded
                  ? SIDEBAR_FOOTER_STYLES.avatarExpanded
                  : SIDEBAR_FOOTER_STYLES.avatarCollapsed
              }
              fallbackClassName={SIDEBAR_FOOTER_STYLES.avatarFallback}
            />
            {expanded ? (
              <span className={SIDEBAR_FOOTER_STYLES.accountText}>
                <span className={SIDEBAR_FOOTER_STYLES.accountTitle}>{accountTitle}</span>
                <span className={SIDEBAR_FOOTER_STYLES.accountSubtitle}>{accountSubtitle}</span>
              </span>
            ) : null}
          </button>
        }
      />

      {expanded ? settingsButton : null}
    </div>
  );
}
