"use client";

import type { ComponentProps, ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { COMPOSER_TOOL_CHIP_STYLES as s } from "@/css/composer.styles";

export interface ComposerToolChipProps
  extends Omit<ComponentProps<typeof Button>, "children" | "size" | "variant"> {
  label?: ReactNode;
  children?: ReactNode;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  removable?: boolean;
  size?: keyof typeof s.sizes;
}

export function ComposerToolChip({
  label,
  children,
  leadingIcon,
  trailingIcon,
  removable = false,
  size = "md",
  className,
  ...props
}: ComposerToolChipProps) {
  return (
    <Button
      variant="ghost"
      className={cn(s.base, s.sizes[size], className)}
      {...props}
    >
      {leadingIcon ? <span className={s.leadingIcon}>{leadingIcon}</span> : null}

      {label !== undefined && label !== null ? (
        <span className={s.label}>{label}</span>
      ) : (
        children
      )}

      {trailingIcon}

      {removable ? (
        <span className={s.removeWrap}>
          <X className={s.removeIcon} strokeWidth={2.2} />
        </span>
      ) : null}
    </Button>
  );
}
