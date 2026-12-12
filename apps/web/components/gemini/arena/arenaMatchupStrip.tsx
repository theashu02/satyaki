"use client";

import { Eye, EyeOff, RefreshCw, Scale } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import {
  ARENA_MODEL_OPTIONS,
  getArenaModelLabel,
  getNextArenaModelId,
} from "@/lib/arena/constants";
import {
  setSelectedModel,
  setSingleModelId,
  toggleBlindMode,
} from "@/store/arenaConfigSlice";
import { useSingleModeConstraint } from "@/hooks/useSingleModeConstraint";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectIsAnyStreaming } from "@/store/selectors";
import { getSlotLetter, getSlotTone } from "./arenaTypes";

export function ArenaMatchupStrip() {
  const dispatch = useAppDispatch();
  const responseMode = useAppSelector(
    (state) => state.arenaConfig.responseMode,
  );
  const singleModelId = useAppSelector(
    (state) => state.arenaConfig.singleModelId,
  );
  const selectedModels = useAppSelector(
    (state) => state.arenaConfig.selectedModels,
  );
  const judgeModel = useAppSelector((state) => state.arenaConfig.judgeModel);
  const blindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const { isImageMode, isLockedSingle, lockReason } =
    useSingleModeConstraint();
  const isStreaming = useAppSelector(selectIsAnyStreaming);
  const isSingle = isLockedSingle || responseMode === "single";

  const cycleSingleModel = () => {
    if (isStreaming || ARENA_MODEL_OPTIONS.length === 0) return;
    const nextModelId = getNextArenaModelId(singleModelId);
    if (nextModelId) {
      dispatch(setSingleModelId(nextModelId));
    }
  };

  const cycleModelForSlot = (slotIndex: number, currentModelId: string) => {
    if (isStreaming || ARENA_MODEL_OPTIONS.length === 0) return;
    const nextModelId = getNextArenaModelId(currentModelId);
    if (nextModelId && (slotIndex === 0 || slotIndex === 1 || slotIndex === 2)) {
      dispatch(setSelectedModel({ index: slotIndex, modelId: nextModelId }));
    }
  };

  return (
    <div
      className={cn(
        "no-scrollbar order-4 mx-auto mt-3 flex w-full max-w-165 flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:order-5 sm:mt-4 sm:flex-wrap sm:justify-center sm:overflow-visible sm:pb-0",
        isSingle
          ? "justify-center"
          : "justify-start sm:justify-center",
      )}
      aria-label="Active chat mode and model setup"
    >
      {isImageMode ? (
        <Badge
          variant="outline"
          className="h-7 gap-1.5 border-gemini-border/80 bg-gemini-surface-elevated/80 px-3 text-xs font-normal text-gemini-text"
        >
          <span className="size-2 rounded-full bg-gemini-accent" />
          <span className="font-medium">FLUX.1 schnell</span>
          <span className="text-gemini-text-subtle">
            · Single image mode (3-model disabled)
          </span>
        </Badge>
      ) : isSingle ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="outline"
                size="xs"
                disabled={isStreaming}
                onClick={cycleSingleModel}
                className="group h-7 rounded-full border-gemini-border/80 bg-gemini-surface-elevated/80 px-3 text-xs font-normal text-gemini-text shadow-none hover:border-gemini-outline hover:bg-gemini-surface dark:border-gemini-border/80 dark:bg-gemini-surface-elevated/80 dark:hover:bg-gemini-surface"
              >
                <span className="size-2 rounded-full bg-gemini-accent" />
                <span className="font-medium">
                  {getArenaModelLabel(singleModelId)}
                </span>
                <RefreshCw className="size-3 text-gemini-text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
              </Button>
            }
          />
          <TooltipContent>
            {isLockedSingle && lockReason
              ? `${lockReason}. Click to switch single-mode model`
              : "Click to switch single-mode model"}
          </TooltipContent>
        </Tooltip>
      ) : (
        <>
          {selectedModels.map((modelId, index) => {
            const tone = getSlotTone(index);
            return (
              <Tooltip key={`${index}-${modelId}`}>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isStreaming}
                      onClick={() => cycleModelForSlot(index, modelId)}
                      className="group h-7 rounded-full border-gemini-border/80 bg-gemini-surface-elevated/80 px-2.5 text-xs font-normal text-gemini-text shadow-none hover:border-gemini-outline hover:bg-gemini-surface dark:border-gemini-border/80 dark:bg-gemini-surface-elevated/80 dark:hover:bg-gemini-surface"
                    >
                      <span
                        className={cn(
                          "inline-flex size-4 items-center justify-center rounded-full border text-xs font-semibold",
                          tone.badgeClass,
                        )}
                      >
                        {getSlotLetter(index)}
                      </span>
                      <span className="max-w-36 truncate font-medium">
                        {getArenaModelLabel(modelId)}
                      </span>
                      <RefreshCw className="size-3 text-gemini-text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
                    </Button>
                  }
                />
                <TooltipContent>
                  Click to switch Slot {getSlotLetter(index)} contender
                </TooltipContent>
              </Tooltip>
            );
          })}

          <Badge
            variant="outline"
            className="h-7 gap-1 border-gemini-border/70 bg-gemini-surface/75 px-2.5 text-xs font-normal text-gemini-text-muted"
          >
            <Scale className="size-3 text-gemini-text-subtle" />
            <span>Judge: {getArenaModelLabel(judgeModel)}</span>
          </Badge>

          <Button
            variant="outline"
            size="xs"
            onClick={() => dispatch(toggleBlindMode())}
            aria-pressed={blindMode}
            className={cn(
              "h-7 rounded-full px-2.5 text-xs font-medium shadow-none",
              blindMode
                ? "border-gemini-brand-purple/40 bg-gemini-brand-purple/12 text-gemini-brand-purple hover:bg-gemini-brand-purple/15 dark:border-gemini-brand-purple/40 dark:bg-gemini-brand-purple/12"
                : "border-gemini-border/80 bg-gemini-surface-elevated/80 text-gemini-text-muted hover:bg-gemini-surface hover:text-gemini-text dark:border-gemini-border/80 dark:bg-gemini-surface-elevated/80 dark:hover:bg-gemini-surface",
            )}
          >
            {blindMode ? (
              <>
                <EyeOff className="size-3" />
                <span>Blind On</span>
              </>
            ) : (
              <>
                <Eye className="size-3" />
                <span>Blind Off</span>
              </>
            )}
          </Button>
        </>
      )}
    </div>
  );
}
