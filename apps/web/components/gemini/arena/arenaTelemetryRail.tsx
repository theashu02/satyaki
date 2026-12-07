"use client";

import { memo } from "react";
import { AlertCircle, CheckCircle2, EyeOff, Trophy, Zap } from "lucide-react";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { useAppSelector } from "@/store/hooks";
import { selectModelStream, type JudgeStatus, type ModelStream } from "@/store/arenaStreamSlice";
import { cn } from "@repo/ui/utils";
import {
  IDLE_MODEL_STREAM,
  estimateStreamProgress,
  formatMsCompact,
  getSlotLetter,
  getSlotTone,
  isContenderIdentityHidden,
  type StageDisplaySlot,
} from "./arenaTypes";

interface TelemetryLaneNodeProps {
  slot: StageDisplaySlot;
  isLive: boolean;
  snapshotStream?: ModelStream;
  snapshotBlindMode?: boolean;
  snapshotJudgeStatus?: JudgeStatus;
  isFocused: boolean;
  onFocusModel: (modelId: string) => void;
}

const TelemetryLaneNode = memo(function TelemetryLaneNode({
  slot,
  isLive,
  snapshotStream,
  snapshotBlindMode,
  snapshotJudgeStatus,
  isFocused,
  onFocusModel,
}: TelemetryLaneNodeProps) {
  // Isolate stream subscription to this slot leaf so sibling lanes never re-render on token chunks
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
  const progress = estimateStreamProgress(stream);
  const outputTokens = stream.usage?.outputTokens ?? null;

  return (
    <button
      type="button"
      onClick={() => onFocusModel(slot.modelId)}
      aria-pressed={isFocused}
      className={cn(
        "group relative flex w-full flex-col gap-2 overflow-hidden rounded-2xl border px-3.5 py-2.5 text-left transition-colors",
        "bg-gemini-surface-elevated/80 hover:bg-gemini-surface",
        isWinner
          ? "border-gemini-success/45"
          : isFocused
            ? tone.activeBorderClass
            : "border-gemini-border/80",
        isFocused && "ring-2 ring-gemini-accent/25",
      )}
    >
      <div className="flex items-center justify-between gap-2">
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

          <span className="truncate text-xs font-medium text-gemini-text">
            {displayName}
          </span>

          {hideIdentity && (
            <EyeOff
              className="size-3 shrink-0 text-gemini-text-subtle"
              aria-label="Blind identity hidden"
            />
          )}
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 text-xs">
          {stream.status === "streaming" && (
            <span className="inline-flex items-center gap-1 font-medium text-gemini-accent">
              <span className="size-1.5 animate-pulse rounded-full bg-gemini-accent" />
              Live
            </span>
          )}
          {stream.status === "done" && (
            <CheckCircle2 className="size-3.5 text-gemini-success" />
          )}
          {stream.status === "error" && (
            <AlertCircle className="size-3.5 text-gemini-brand-red" />
          )}
          {stream.status === "idle" && (
            <span className="text-gemini-text-subtle">Ready</span>
          )}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gemini-text-subtle">
        <div className="flex items-center gap-2.5 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Zap className="size-3 text-gemini-brand-yellow" />
            <span>TTFT {formatMsCompact(stream.ttftMs)}</span>
          </span>
          <span>Total {formatMsCompact(stream.totalMs)}</span>
        </div>

        {outputTokens !== null && (
          <span className="rounded-full bg-gemini-surface px-2 py-0.5 tabular-nums text-gemini-text-muted">
            {outputTokens} tok
          </span>
        )}
      </div>

      <div
        aria-hidden="true"
        className="h-1 w-full overflow-hidden rounded-full bg-gemini-border/40"
      >
        <div
          className={cn(
            "h-full w-full origin-left transition-transform duration-200 ease-out",
            stream.status === "error"
              ? "bg-gemini-brand-red"
              : isWinner
                ? "bg-gemini-success"
                : tone.barClass,
          )}
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
    </button>
  );
});

interface ArenaTelemetryRailProps {
  slots: StageDisplaySlot[];
  isLive: boolean;
  snapshotByModel?: Record<string, ModelStream>;
  snapshotBlindMode?: boolean;
  snapshotJudgeStatus?: JudgeStatus;
  focusedModelId: string | null;
  onFocusModel: (modelId: string) => void;
}

export const ArenaTelemetryRail = memo(function ArenaTelemetryRail({
  slots,
  isLive,
  snapshotByModel,
  snapshotBlindMode,
  snapshotJudgeStatus,
  focusedModelId,
  onFocusModel,
}: ArenaTelemetryRailProps) {
  if (!slots.length) return null;

  return (
    <div
      className="grid grid-cols-1 gap-2 sm:grid-cols-3"
      role="group"
      aria-label="Concurrent model race telemetry"
    >
      {slots.map((slot) => (
        <TelemetryLaneNode
          key={slot.modelId}
          slot={slot}
          isLive={isLive}
          snapshotStream={snapshotByModel?.[slot.modelId]}
          snapshotBlindMode={snapshotBlindMode}
          snapshotJudgeStatus={snapshotJudgeStatus}
          isFocused={focusedModelId === slot.modelId}
          onFocusModel={onFocusModel}
        />
      ))}
    </div>
  );
});
