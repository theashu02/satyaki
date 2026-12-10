"use client";

import { memo, type ComponentProps, type ReactNode } from "react";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";

interface TooltipIconButtonProps extends ComponentProps<typeof Button> {
  tooltip: ReactNode;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  tooltipSideOffset?: number;
}

export const TooltipIconButton = memo(function TooltipIconButton({
  tooltip,
  tooltipSide = "top",
  tooltipSideOffset,
  type = "button",
  variant = "ghost",
  children,
  ...buttonProps
}: TooltipIconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button type={type} variant={variant} {...buttonProps}>
            {children}
          </Button>
        }
      />
      <TooltipContent side={tooltipSide} sideOffset={tooltipSideOffset}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
});
