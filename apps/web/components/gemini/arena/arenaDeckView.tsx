"use client";

import { memo, useRef, useState, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight, Columns2, EyeOff, FileText, Trophy } from "lucide-react";
import { Button } from "@repo/ui/button";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { useAppSelector } from "@/store/hooks";
import {
  selectModelStream,
  type JudgeStatus,
  type ModelStream,
} from "@/store/arenaStreamSlice";
import { cn } from "@repo/ui/utils";
import { ArenaModelCard } from "./arenaModelCard";
import {
  IDLE_MODEL_STREAM,
  formatMsCompact,
  getSlotLetter,
  getSlotTone,
  isContenderIdentityHidden,
  type StageDisplaySlot,
} from "./arenaTypes";

interface DeckContenderTabProps {
  slot: StageDisplaySlot;
  isLive: boolean;
  snapshotStream?: ModelStream;
  snapshotBlindMode?: boolean;
  snapshotJudgeStatus?: JudgeStatus;
  selectedLabel: string | null;
  onSelect: (modelId: string) => void;
}

const DeckContenderTab = memo(function DeckContenderTab({
  slot,
  isLive,
  snapshotStream,
  snapshotBlindMode,
  snapshotJudgeStatus,
  selectedLabel,
  onSelect,
}: DeckContenderTabProps) {
  const liveStream = useAppSelector((state) =>
    isLive ? selectModelStream(slot.modelId)(state) : undefined,
  );
  const liveBlindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const liveJudgeStatus = useAppSelector((state) => state.arenaStream.judge.status);

  const stream =
    (isLive ? liveStream : snapshotStream) ?? IDLE_MODEL_STREAM;
  const blindMode = isLive ? liveBlindMode : (snapshotBlindMode ?? false);
  const judgeStatus = isLive ? liveJudgeStatus : (snapshotJudgeStatus ?? "idle");

  const hideIdentity = isContenderIdentityHidden(blindMode, judgeStatus);
  const displayName = hideIdentity
    ? slot.blindLabel
    : getArenaModelLabel(slot.modelId);
  const tone = getSlotTone(slot.slotIndex);
  const isWinner = slot.rank === 1;
  const isSelected = selectedLabel !== null;

  return (
    <button
      type="button"
      onClick={() => onSelect(slot.modelId)}
      aria-pressed={isSelected}
      className={cn(
        "flex min-w-0 items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-colors",
        isSelected
          ? isWinner
            ? "border-gemini-success/50 bg-gemini-surface shadow-gemini-composer"
            : cn("bg-gemini-surface shadow-gemini-composer", tone.activeBorderClass)
          : "border-gemini-border/70 bg-gemini-surface-elevated/70 hover:bg-gemini-surface",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={cn(
            "inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
            isWinner
              ? "border-gemini-success/40 bg-gemini-success/15 text-gemini-success"
              : tone.badgeClass,
          )}
        >
          {isWinner ? (
            <Trophy className="size-3.5" />
          ) : slot.rank !== null ? (
            `#${slot.rank}`
          ) : (
            getSlotLetter(slot.slotIndex)
          )}
        </span>

        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-gemini-text">
            {displayName}
          </p>
          <p className="truncate text-xs tabular-nums text-gemini-text-subtle">
            {stream.status === "streaming"
              ? "Streaming..."
              : formatMsCompact(stream.totalMs)}
            {slot.ranking && judgeStatus === "done"
              ? ` · ${slot.ranking.accuracyScore + slot.ranking.clarityScore}/20`
              : ""}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {hideIdentity && <EyeOff className="size-3 text-gemini-text-subtle" />}
        {selectedLabel && (
          <span className="rounded-full bg-gemini-surface-active px-2 py-0.5 text-xs font-medium text-gemini-surface-active-fg">
            {selectedLabel}
          </span>
        )}
      </div>
    </button>
  );
});

interface ArenaDeckViewProps {
  slots: StageDisplaySlot[];
  activeModelId: string;
  onActiveModelChange: (modelId: string) => void;
  isLive: boolean;
  snapshotByModel?: Record<string, ModelStream>;
  snapshotBlindMode?: boolean;
  snapshotJudgeStatus?: JudgeStatus;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

export function ArenaDeckView({
  slots,
  activeModelId,
  onActiveModelChange,
  isLive,
  snapshotByModel,
  snapshotBlindMode,
  snapshotJudgeStatus,
  onOpenCodeInCanvas,
}: ArenaDeckViewProps) {
  const [compareTwo, setCompareTwo] = useState(false);
  const [secondaryModelId, setSecondaryModelId] = useState<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  if (!slots.length) return null;

  const activeIndex = Math.max(
    0,
    slots.findIndex((item) => item.modelId === activeModelId),
  );
  const primarySlot = slots[activeIndex] ?? slots[0]!;

  // Pick a distinct default secondary contender for side-by-side comparison
  const fallbackSecondary =
    slots.find((item) => item.modelId !== primarySlot.modelId) ?? primarySlot;
  const resolvedSecondarySlot =
    slots.find(
      (item) =>
        item.modelId === secondaryModelId && item.modelId !== primarySlot.modelId,
    ) ?? fallbackSecondary;

  const stepFocus = (delta: number) => {
    const nextIndex = (activeIndex + delta + slots.length) % slots.length;
    const nextSlot = slots[nextIndex];
    if (nextSlot) {
      onActiveModelChange(nextSlot.modelId);
    }
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (compareTwo || event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (compareTwo || !touchStartRef.current) return;
    const touch = event.changedTouches[0];
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      stepFocus(dx < 0 ? 1 : -1);
    }
  };

  const handleTabSelect = (modelId: string) => {
    if (!compareTwo) {
      onActiveModelChange(modelId);
      return;
    }
    if (modelId === primarySlot.modelId) {
      return;
    }
    setSecondaryModelId(modelId);
  };

  return (
    <div
      className="animate-gemini-enter space-y-3"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-gemini-text-muted">
          {compareTwo
            ? "Pick a second contender below to inspect head-to-head"
            : `Inspecting ${activeIndex + 1} of ${slots.length} · Swipe or use arrows`}
        </span>

        <div className="flex items-center gap-1.5">
          {!compareTwo && slots.length > 1 && (
            <div className="inline-flex items-center gap-1 rounded-full border border-gemini-border/80 bg-gemini-surface p-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => stepFocus(-1)}
                aria-label="Previous contender"
                className="size-7 rounded-full text-gemini-text-muted hover:text-gemini-text"
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <span className="px-1.5 text-xs tabular-nums text-gemini-text-muted">
                {activeIndex + 1}/{slots.length}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => stepFocus(1)}
                aria-label="Next contender"
                className="size-7 rounded-full text-gemini-text-muted hover:text-gemini-text"
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          )}

          {slots.length >= 2 && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setCompareTwo((prev) => !prev)}
              className={cn(
                "hidden items-center gap-1.5 rounded-full border-gemini-border text-xs md:inline-flex",
                compareTwo
                  ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                  : "text-gemini-text-muted hover:text-gemini-text",
              )}
            >
              {compareTwo ? (
                <>
                  <FileText className="size-3.5" />
                  <span>Single focus</span>
                </>
              ) : (
                <>
                  <Columns2 className="size-3.5" />
                  <span>Compare 2</span>
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {slots.map((slot) => {
          let selectedLabel: string | null = null;
          if (slot.modelId === primarySlot.modelId) {
            selectedLabel = compareTwo ? "Left" : "Active";
          } else if (compareTwo && slot.modelId === resolvedSecondarySlot.modelId) {
            selectedLabel = "Right";
          }

          return (
            <DeckContenderTab
              key={slot.modelId}
              slot={slot}
              isLive={isLive}
              snapshotStream={snapshotByModel?.[slot.modelId]}
              snapshotBlindMode={snapshotBlindMode}
              snapshotJudgeStatus={snapshotJudgeStatus}
              selectedLabel={selectedLabel}
              onSelect={handleTabSelect}
            />
          );
        })}
      </div>

      {compareTwo && resolvedSecondarySlot.modelId !== primarySlot.modelId ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <ArenaModelCard
            modelId={primarySlot.modelId}
            slotIndex={primarySlot.slotIndex}
            blindLabel={primarySlot.blindLabel}
            isLive={isLive}
            snapshotStream={snapshotByModel?.[primarySlot.modelId]}
            snapshotBlindMode={snapshotBlindMode}
            snapshotJudgeStatus={snapshotJudgeStatus}
            snapshotRanking={primarySlot.ranking}
            variant="spotlight"
            isFocused
            onOpenCodeInCanvas={onOpenCodeInCanvas}
          />
          <ArenaModelCard
            modelId={resolvedSecondarySlot.modelId}
            slotIndex={resolvedSecondarySlot.slotIndex}
            blindLabel={resolvedSecondarySlot.blindLabel}
            isLive={isLive}
            snapshotStream={snapshotByModel?.[resolvedSecondarySlot.modelId]}
            snapshotBlindMode={snapshotBlindMode}
            snapshotJudgeStatus={snapshotJudgeStatus}
            snapshotRanking={resolvedSecondarySlot.ranking}
            variant="spotlight"
            onOpenCodeInCanvas={onOpenCodeInCanvas}
          />
        </div>
      ) : (
        <ArenaModelCard
          modelId={primarySlot.modelId}
          slotIndex={primarySlot.slotIndex}
          blindLabel={primarySlot.blindLabel}
          isLive={isLive}
          snapshotStream={snapshotByModel?.[primarySlot.modelId]}
          snapshotBlindMode={snapshotBlindMode}
          snapshotJudgeStatus={snapshotJudgeStatus}
          snapshotRanking={primarySlot.ranking}
          variant="spotlight"
          isFocused
          onOpenCodeInCanvas={onOpenCodeInCanvas}
        />
      )}
    </div>
  );
}
