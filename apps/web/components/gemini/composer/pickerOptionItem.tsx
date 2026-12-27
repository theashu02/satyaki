"use client";

import type { ComponentProps, ReactNode } from "react";
import { Check } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem } from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import { PICKER_OPTION_STYLES as s } from "@/css/composer.styles";

export interface PickerMenuContentProps extends Omit<
  ComponentProps<typeof DropdownMenuContent>,
  "side" | "sideOffset"
> {
  menuPlacement: "up" | "down";
  sideOffset?: number;
}

export function PickerMenuContent({
  menuPlacement,
  align = "start",
  sideOffset = 8,
  className,
  ...props
}: PickerMenuContentProps) {
  return (
    <DropdownMenuContent
      side={menuPlacement === "up" ? "top" : "bottom"}
      align={align}
      sideOffset={sideOffset}
      className={cn(s.menuSurface, className)}
      {...props}
    />
  );
}

export interface PickerOptionItemProps {
  label: string;
  meta?: string;
  icon?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  className?: string;
  onSelect: () => void;
}

export function PickerOptionItem({
  label,
  meta,
  icon,
  selected = false,
  disabled = false,
  className,
  onSelect,
}: PickerOptionItemProps) {
  return (
    <DropdownMenuItem
      disabled={disabled}
      onClick={disabled ? undefined : onSelect}
      className={cn(s.item, className)}
    >
      <span className={s.iconWrap}>
        {icon ?? (selected ? <Check className={s.checkLead} strokeWidth={1.75} /> : null)}
      </span>

      <span className={s.textWrap}>
        <span className={s.label}>{label}</span>
        {meta ? <span className={s.meta}>{meta}</span> : null}
      </span>

      {icon && selected ? <Check className={s.checkTrail} strokeWidth={1.75} /> : null}
    </DropdownMenuItem>
  );
}
