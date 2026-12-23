"use client";

import type { ComponentProps, ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";

const CHIP_SIZE_CLASSES = {
  sm: "h-7 gap-1.5 px-2.5 text-xs",
  md: "h-9 gap-1.5 px-3 text-[14px]",
} as const;

export interface ComposerToolChipProps
  extends Omit<ComponentProps<typeof Button>, "children" | "size" | "variant"> {
  label?: ReactNode;
  children?: ReactNode;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  removable?: boolean;
  size?: keyof typeof CHIP_SIZE_CLASSES;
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
      className={cn(
        "group/chip inline-flex max-w-full min-w-0 shrink items-center rounded-full border-0 bg-black/8 py-0 font-medium text-gemini-text transition-colors duration-150 hover:bg-black/14 hover:text-gemini-text active:translate-y-0 disabled:pointer-events-none disabled:opacity-55 motion-reduce:transition-none dark:bg-white/12 dark:text-[#e6e6e6] dark:hover:bg-white/18",
        CHIP_SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {leadingIcon ? (
        <span className="inline-flex shrink-0 items-center">
          {leadingIcon}
        </span>
      ) : null}

      {label !== undefined && label !== null ? (
        <span className="truncate font-normal">{label}</span>
      ) : (
        children
      )}

      {trailingIcon}

      {removable ? (
        <span
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-current opacity-75 transition-opacity duration-150 sm:hidden sm:opacity-85 sm:group-hover/chip:inline-flex sm:group-focus-visible/chip:inline-flex"
        >
          <X className="size-5" strokeWidth={2.2} />
        </span>
      ) : null}
    </Button>
  );
}
