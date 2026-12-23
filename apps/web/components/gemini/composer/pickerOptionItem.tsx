"use client";

import type { ComponentProps, ReactNode } from "react";
import { Check } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem } from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";

const PICKER_MENU_SURFACE_CLASS =
  "no-scrollbar w-58 max-w-[calc(100vw-1.5rem)] rounded-[20px] border border-gemini-border/65 bg-gemini-composer p-2 shadow-gemini-elevated ring-0";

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
      className={cn(PICKER_MENU_SURFACE_CLASS, className)}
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
      className={cn(
        "text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text cursor-pointer items-center gap-2 rounded-lg p-2 transition-colors duration-150 motion-reduce:transition-none",
        className,
      )}
    >
      <span className="text-gemini-text flex size-5 shrink-0 items-center justify-center">
        {icon ?? (selected ? <Check className="size-4.5" strokeWidth={1.75} /> : null)}
      </span>

      <span className="min-w-0 flex-1">
        <span className="text-gemini-text block truncate text-[13px] leading-4.25 font-normal">
          {label}
        </span>
        {meta ? (
          <span className="text-gemini-text/55 block truncate text-[12px] leading-4.25 font-normal">
            {meta}
          </span>
        ) : null}
      </span>

      {icon && selected ? (
        <Check className="text-gemini-text size-4 shrink-0" strokeWidth={1.75} />
      ) : null}
    </DropdownMenuItem>
  );
}
