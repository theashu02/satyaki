"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";

interface SidebarRailButtonProps {
  label: string;
  active?: boolean;
  expanded: boolean;
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
}

export function SidebarRailButton({
  label,
  active = false,
  expanded,
  href,
  onClick,
  icon,
}: SidebarRailButtonProps) {
  const sharedClassName = cn(
    "transition-colors",
    expanded
      ? "h-9 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-normal"
      : "size-10 justify-center rounded-full p-0",
    active
      ? "bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active"
      : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  );

  const control = href ? (
    <Link
      href={href}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={cn(buttonVariants({ variant: "ghost" }), sharedClassName)}
    >
      {icon}
      {expanded ? <span className="truncate">{label}</span> : null}
    </Link>
  ) : (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      aria-label={label}
      className={sharedClassName}
    >
      {icon}
      {expanded ? <span className="truncate">{label}</span> : null}
    </Button>
  );

  if (expanded) return control;

  return (
    <Tooltip>
      <TooltipTrigger render={control} />
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
