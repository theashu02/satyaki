"use client";

import { memo, type ReactNode } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { SIDEBAR_RAIL_BUTTON_STYLES } from "@/css/sidebar.styles";

interface SidebarRailButtonProps {
  label: string;
  active?: boolean;
  expanded: boolean;
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  className?: string;
}

export const SidebarRailButton = memo(function SidebarRailButton({
  label,
  active = false,
  expanded,
  href,
  onClick,
  icon,
  className,
}: SidebarRailButtonProps) {
  const sharedClassName = cn(
    SIDEBAR_RAIL_BUTTON_STYLES.base,
    expanded ? SIDEBAR_RAIL_BUTTON_STYLES.expanded : SIDEBAR_RAIL_BUTTON_STYLES.collapsed,
    active ? SIDEBAR_RAIL_BUTTON_STYLES.active : SIDEBAR_RAIL_BUTTON_STYLES.idle,
    className,
  );
  const innerContent = (
    <>
      {icon}
      {expanded ? <span className={SIDEBAR_RAIL_BUTTON_STYLES.label}>{label}</span> : null}
    </>
  );

  const control = href ? (
    <Link
      href={href}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={cn(buttonVariants({ variant: "ghost" }), sharedClassName)}
    >
      {innerContent}
    </Link>
  ) : (
    <Button variant="ghost" onClick={onClick} aria-label={label} className={sharedClassName}>
      {innerContent}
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
});
