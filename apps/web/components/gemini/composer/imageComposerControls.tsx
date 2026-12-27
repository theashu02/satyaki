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
import { IMAGE_CONTROLS_STYLES as s } from "@/css/composer.styles";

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
  const imageAspectRatio = useAppSelector((state) => state.composer.imageAspectRatio);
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
                  className={cn(s.trigger, hasNonDefaultSetting ? s.triggerActive : s.triggerIdle)}
                >
                  <SlidersHorizontal className={s.triggerIcon} />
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
        className={s.content}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className={s.label}>Aspect ratio</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={imageAspectRatio}
            onValueChange={(val) => dispatch(setImageAspectRatio(val as ImageAspectRatio))}
          >
            {IMAGE_ASPECT_RATIOS.map((ratio) => (
              <DropdownMenuRadioItem key={ratio.id} value={ratio.id} className={s.item}>
                {ratio.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className={s.separator} />

        <DropdownMenuGroup>
          <DropdownMenuLabel className={s.label}>Quality</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={String(imageSteps)}
            onValueChange={(val) => dispatch(setImageSteps(Number(val)))}
          >
            {IMAGE_QUALITY_PRESETS.map((preset) => (
              <DropdownMenuRadioItem
                key={preset.steps}
                value={String(preset.steps)}
                className={s.item}
              >
                {preset.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className={s.separator} />

        <div className={s.modelRow}>
          <span>Model</span>
          <span className={s.modelName}>FLUX.1 schnell</span>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
