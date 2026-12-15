"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Settings } from "lucide-react";
import { Avatar, AvatarFallback } from "@repo/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { TooltipIconButton } from "../shared/tooltipIconButton";

const SettingsPopoverBody = dynamic(
  () =>
    import("../shared/settingsPopoverBody").then(
      (mod) => mod.SettingsPopoverBody,
    ),
  { ssr: false, loading: () => null },
);

export function SidebarFooter({ expanded }: { expanded: boolean }) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
      <div
        className={cn(
          "shrink-0",
          expanded
            ? "flex items-center justify-between gap-2 px-2.5 pb-3 pt-2"
            : "flex flex-col items-center gap-1 px-1.5 pb-2.5 pt-1.5",
        )}
      >
        {!expanded ? (
          <TooltipIconButton
            tooltip="Settings"
            tooltipSide="right"
            tooltipSideOffset={8}
            size="icon"
            aria-label="Settings"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className="size-8 shrink-0 rounded-xl text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            <Settings className="size-4" />
          </TooltipIconButton>
        ) : null}

        <Tooltip>
          <TooltipTrigger
            render={
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    aria-label="Workspace Account"
                    className={cn(
                      "flex items-center gap-2.5 rounded-full transition-colors duration-150 hover:bg-gemini-surface-hover motion-reduce:transition-none",
                      expanded ? "min-w-0 flex-1 p-1 pr-3" : "p-0.5",
                    )}
                  >
                    <span
                      className={cn(
                        "gemini-avatar-ring flex shrink-0 items-center justify-center rounded-full p-[1.5px]",
                        expanded ? "size-8" : "size-7",
                      )}
                    >
                      <Avatar className="size-full after:border-0">
                        <AvatarFallback className="bg-gemini-sidebar text-xs font-semibold text-gemini-text">
                          A
                        </AvatarFallback>
                      </Avatar>
                    </span>
                    {expanded ? (
                      <span className="min-w-0 text-left">
                        <span className="block truncate text-xs font-medium text-gemini-text">
                          Workspace
                        </span>
                        <span className="block truncate text-[11px] text-gemini-text-subtle">
                          Satyaki AI
                        </span>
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

        {expanded ? (
          <TooltipIconButton
            tooltip="Settings"
            tooltipSide="right"
            tooltipSideOffset={8}
            size="icon"
            aria-label="Settings"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className="size-9 shrink-0 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            <Settings className="size-4.5" />
          </TooltipIconButton>
        ) : null}
      </div>

      <PopoverContent
        side={expanded ? "top" : "right"}
        align="start"
        sideOffset={8}
        className="w-64 gap-1 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-2 shadow-2xl ring-0"
      >
        {settingsOpen ? (
          <SettingsPopoverBody onAfterSelect={() => setSettingsOpen(false)} />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
