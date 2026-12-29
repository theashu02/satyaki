"use client";

import { memo } from "react";
import { Eye, ListTree, Zap, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuTrigger } from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import type { KnowledgeBaseRetrievalMode } from "@/common/types";
import { setKnowledgeBaseRetrievalMode, setKnowledgeBaseVision } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { ComposerToolChip } from "../composer/composerToolChip";
import { PickerMenuContent, PickerOptionItem } from "../composer/pickerOptionItem";

const RETRIEVAL_MODE_OPTIONS: ReadonlyArray<{
  value: KnowledgeBaseRetrievalMode;
  label: string;
  hint: string;
  icon: LucideIcon;
}> = [
  {
    value: "hybrid",
    label: "Hybrid",
    hint: "Pre-retrieves relevant pages for fast, direct answers",
    icon: Zap,
  },
  {
    value: "outline",
    label: "Outline agent",
    hint: "Reasons over document outlines with page tools",
    icon: ListTree,
  },
];

export const KnowledgeBaseComposerControls = memo(function KnowledgeBaseComposerControls({
  menuPlacement,
}: {
  menuPlacement: "up" | "down";
}) {
  const dispatch = useAppDispatch();
  const vision = useAppSelector((state) => state.composer.knowledgeBaseVision);
  const retrievalMode = useAppSelector((state) => state.composer.knowledgeBaseRetrievalMode);
  const tooltipSide = menuPlacement === "up" ? "top" : "bottom";
  const activeOption =
    RETRIEVAL_MODE_OPTIONS.find((option) => option.value === retrievalMode) ??
    RETRIEVAL_MODE_OPTIONS[0]!;
  const ActiveModeIcon = activeOption.icon;

  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <ComposerToolChip
              label="Vision"
              leadingIcon={<Eye className="size-4" />}
              className={cn(vision && "bg-gemini-kb-surface text-gemini-text")}
              onClick={() => dispatch(setKnowledgeBaseVision(!vision))}
            />
          }
        />
        <TooltipContent side={tooltipSide}>
          {vision
            ? "Vision on: charts and diagram pages are analyzed visually"
            : "Vision off: click to analyze charts and diagram pages"}
        </TooltipContent>
      </Tooltip>

      <DropdownMenu modal={false}>
        <Tooltip>
          <TooltipTrigger
            render={
              <DropdownMenuTrigger
                render={
                  <ComposerToolChip
                    label={activeOption.label}
                    leadingIcon={<ActiveModeIcon className="size-4" />}
                  />
                }
              />
            }
          />
          <TooltipContent side={tooltipSide}>Knowledge base search mode</TooltipContent>
        </Tooltip>

        <PickerMenuContent menuPlacement={menuPlacement}>
          <DropdownMenuGroup>
            {RETRIEVAL_MODE_OPTIONS.map((option) => {
              const Icon = option.icon;
              return (
                <PickerOptionItem
                  key={option.value}
                  label={option.label}
                  meta={option.hint}
                  icon={<Icon className="size-4" />}
                  selected={retrievalMode === option.value}
                  onSelect={() => dispatch(setKnowledgeBaseRetrievalMode(option.value))}
                />
              );
            })}
          </DropdownMenuGroup>
        </PickerMenuContent>
      </DropdownMenu>
    </>
  );
});
