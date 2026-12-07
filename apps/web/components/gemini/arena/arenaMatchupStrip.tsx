"use client";

import { Eye, EyeOff, RefreshCw, Scale } from "lucide-react";
import { ARENA_MODEL_OPTIONS, getArenaModelLabel } from "@/lib/arena/constants";
import {
  setSelectedModel,
  toggleBlindMode,
} from "@/store/arenaConfigSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { cn } from "@repo/ui/utils";
import { getSlotLetter, getSlotTone } from "./arenaTypes";

export function ArenaMatchupStrip() {
  const dispatch = useAppDispatch();
  const selectedModels = useAppSelector(
    (state) => state.arenaConfig.selectedModels,
  );
  const judgeModel = useAppSelector((state) => state.arenaConfig.judgeModel);
  const blindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const isStreaming = useAppSelector((state) => state.arenaStream.isStreaming);

  const cycleModelForSlot = (slotIndex: number, currentModelId: string) => {
    if (isStreaming || ARENA_MODEL_OPTIONS.length === 0) return;
    const currentIdx = ARENA_MODEL_OPTIONS.findIndex(
      (opt) => opt.id === currentModelId,
    );
    const nextIdx = (currentIdx + 1) % ARENA_MODEL_OPTIONS.length;
    const nextOption = ARENA_MODEL_OPTIONS[nextIdx];
    if (nextOption && (slotIndex === 0 || slotIndex === 1 || slotIndex === 2)) {
      dispatch(setSelectedModel({ index: slotIndex, modelId: nextOption.id }));
    }
  };

  return (
    <div
      className="order-4 mx-auto mt-4 flex w-full max-w-190 flex-wrap items-center justify-center gap-2 sm:order-5 sm:mt-5"
      aria-label="Armed arena contenders"
    >
      {selectedModels.map((modelId, index) => {
        const tone = getSlotTone(index);
        return (
          <button
            key={`${index}-${modelId}`}
            type="button"
            disabled={isStreaming}
            onClick={() => cycleModelForSlot(index, modelId)}
            title={`Click to switch Slot ${getSlotLetter(index)} contender`}
            className={cn(
              "group inline-flex items-center gap-1.5 rounded-full border border-gemini-border/80 bg-gemini-surface-elevated/80 px-2.5 py-1 text-xs text-gemini-text transition-colors hover:border-gemini-outline hover:bg-gemini-surface disabled:cursor-not-allowed disabled:opacity-50",
            )}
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
          </button>
        );
      })}

      <span className="inline-flex items-center gap-1 rounded-full border border-gemini-border/70 bg-gemini-surface/75 px-2.5 py-1 text-xs text-gemini-text-muted">
        <Scale className="size-3 text-gemini-text-subtle" />
        <span>Judge: {getArenaModelLabel(judgeModel)}</span>
      </span>

      <button
        type="button"
        onClick={() => dispatch(toggleBlindMode())}
        aria-pressed={blindMode}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
          blindMode
            ? "border-gemini-brand-purple/40 bg-gemini-brand-purple/12 text-gemini-brand-purple"
            : "border-gemini-border/80 bg-gemini-surface-elevated/80 text-gemini-text-muted hover:text-gemini-text",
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
      </button>
    </div>
  );
}
