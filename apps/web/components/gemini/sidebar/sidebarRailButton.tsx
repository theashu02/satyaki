"use client";

import type { ReactNode } from "react";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";

interface SidebarRailButtonProps {
  label: string;
  active?: boolean;
  expanded: boolean;
  onClick: () => void;
  icon: ReactNode;
}

export function SidebarRailButton({
  label,
  active = false,
  expanded,
  onClick,
  icon,
}: SidebarRailButtonProps) {
  const button = (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "transition-colors",
        expanded
          ? "h-9 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-normal"
          : "size-10 justify-center rounded-full p-0",
        active
          ? "bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active"
          : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
      )}
    >
      {icon}
      {expanded ? <span className="truncate">{label}</span> : null}
    </Button>
  );

  if (expanded) return button;

  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
