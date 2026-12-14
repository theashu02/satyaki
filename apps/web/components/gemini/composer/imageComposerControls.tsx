"use client";

import { memo } from "react";
import { ChevronDown, Frame, SlidersHorizontal } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import type { ImageAspectRatio } from "@satyaki/types";
import { IMAGE_ASPECT_RATIOS } from "@/components/images/imageUtils";
import {
  setImageAspectRatio,
  setImageSteps,
} from "@/store/slices/composerSlice";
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

  const activeQualityLabel =
    IMAGE_QUALITY_PRESETS.find((preset) => preset.steps === imageSteps)?.label ??
    `${imageSteps} steps`;
  const activeAspectLabel =
    IMAGE_ASPECT_RATIOS.find((ratio) => ratio.id === imageAspectRatio)?.id ??
    imageAspectRatio;

  return (
    <div className="mt-2 grid grid-cols-2 gap-2 pt-0.5">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              disabled={isStreaming}
              aria-label={`Aspect ratio ${activeAspectLabel}`}
              className="h-9 justify-center gap-2 rounded-full border-gemini-border/45 bg-transparent px-3 text-[13px] font-medium text-gemini-text hover:bg-gemini-surface-hover"
            >
              <Frame className="size-3.5 shrink-0 text-gemini-text-muted" />
              <span className="truncate sm:hidden">
                Ratio · {activeAspectLabel}
              </span>
              <span className="hidden truncate sm:inline">
                Aspect ratio · {activeAspectLabel}
              </span>
              <ChevronDown className="size-3.5 shrink-0 opacity-70" />
            </Button>
          }
        />
        <DropdownMenuContent
          side={menuPlacement === "up" ? "top" : "bottom"}
          align="start"
          className="w-48 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
        >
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
                className="rounded-xl py-2 pl-3 text-xs text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
              >
                {ratio.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              disabled={isStreaming}
              aria-label={`Image quality ${activeQualityLabel}`}
              className="h-9 justify-center gap-2 rounded-full border-gemini-border/45 bg-transparent px-3 text-[13px] font-medium text-gemini-text hover:bg-gemini-surface-hover"
            >
              <SlidersHorizontal className="size-3.5 shrink-0 text-gemini-text-muted" />
              <span className="truncate">{activeQualityLabel}</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-70" />
            </Button>
          }
        />
        <DropdownMenuContent
          side={menuPlacement === "up" ? "top" : "bottom"}
          align="end"
          className="w-48 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-2xl ring-0"
        >
          <DropdownMenuRadioGroup
            value={String(imageSteps)}
            onValueChange={(val) => dispatch(setImageSteps(Number(val)))}
          >
            {IMAGE_QUALITY_PRESETS.map((preset) => (
              <DropdownMenuRadioItem
                key={preset.steps}
                value={String(preset.steps)}
                className="rounded-xl py-2 pl-3 text-xs text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
              >
                {preset.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
});
