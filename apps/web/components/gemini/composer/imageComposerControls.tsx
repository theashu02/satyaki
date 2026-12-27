"use client";

import { memo } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import type { ImageAspectRatio } from "@satyaki/types";
import { IMAGE_ASPECT_RATIOS } from "@/components/images/imageUtils";
import { setImageAspectRatio, setImageSteps } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const IMAGE_QUALITY_PRESETS: ReadonlyArray<{
  steps: number;
  label: string;
}> = [
  { steps: 4, label: "4 steps · Fast" },
  { steps: 6, label: "6 steps · Balanced" },
  { steps: 8, label: "8 steps · Detailed" },
];

export const ImageComposerControls = memo(function ImageComposerControls({
  menuPlacement,
  isStreaming,
}: {
  menuPlacement: "up" | "down";
  isStreaming: boolean;
}) {
  const dispatch = useAppDispatch();
  const imageAspectRatio = useAppSelector(
    (state) => state.composer.imageAspectRatio,
  );
  const imageSteps = useAppSelector((state) => state.composer.imageSteps);

  const hasNonDefaultSetting = imageAspectRatio !== "1:1" || imageSteps !== 4;
  const badgeSummary = [
    imageAspectRatio !== "1:1" ? imageAspectRatio : null,
    imageSteps !== 4 ? `${imageSteps}s` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <DropdownMenu modal={false}>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  disabled={isStreaming}
                  className={cn(
                    "h-9 shrink-0 rounded-full text-gemini-text-muted transition-colors duration-150 hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10",
                    hasNonDefaultSetting
                      ? "gap-1.5 bg-black/8 px-3 text-[12.5px] font-medium text-gemini-text dark:bg-white/12"
                      : "size-9 p-0",
                  )}
                >
                  <SlidersHorizontal className="size-4 shrink-0" />
                  {hasNonDefaultSetting ? <span>{badgeSummary}</span> : null}
                </Button>
              }
            />
          }
        />
        <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
          Aspect ratio & quality
        </TooltipContent>
      </Tooltip>

      <DropdownMenuContent
        side={menuPlacement === "up" ? "top" : "bottom"}
        align="start"
        sideOffset={8}
        className="w-56 rounded-3xl border border-gemini-border/70 bg-gemini-surface-elevated p-2 shadow-gemini-elevated ring-0"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
            Aspect ratio
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={imageAspectRatio}
            onValueChange={(val) =>
              dispatch(setImageAspectRatio(val as ImageAspectRatio))
            }
          >
            {IMAGE_ASPECT_RATIOS.map((ratio) => (
              <DropdownMenuRadioItem
                key={ratio.id}
                value={ratio.id}
                className="rounded-xl py-1.5 pl-3 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
              >
                {ratio.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-1.5 bg-gemini-border/60" />

        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
            Quality
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={String(imageSteps)}
            onValueChange={(val) => dispatch(setImageSteps(Number(val)))}
          >
            {IMAGE_QUALITY_PRESETS.map((preset) => (
              <DropdownMenuRadioItem
                key={preset.steps}
                value={String(preset.steps)}
                className="rounded-xl py-1.5 pl-3 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
              >
                {preset.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-1.5 bg-gemini-border/60" />

        <div className="flex items-center justify-between px-3 py-1 text-[11px] text-gemini-text-subtle">
          <span>Model</span>
          <span className="font-medium text-gemini-text-muted">
            FLUX.1 schnell
          </span>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
