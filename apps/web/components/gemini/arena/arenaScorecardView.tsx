"use client";

import { memo } from "react";
import { ArrowUpRight, EyeOff, PanelRightOpen, Pin, Trophy, Zap } from "lucide-react";
import { Button } from "@repo/ui/button";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { pinResponse } from "@/store/arenaConfigSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  selectModelStream,
  type JudgeStatus,
  type ModelStream,
} from "@/store/arenaStreamSlice";
import type { JudgeVerdict } from "@satyaki/types";
import { cn } from "@repo/ui/utils";
import {
  IDLE_MODEL_STREAM,
  formatMsCompact,
  formatMsToSeconds,
  getSlotLetter,
  getSlotTone,
  isContenderIdentityHidden,
  type StageDisplaySlot,
} from "./arenaTypes";

interface ScorecardSpeedRowProps {
  slot: StageDisplaySlot;
  isLive: boolean;
  snapshotStream?: ModelStream;
  snapshotBlindMode?: boolean;
  snapshotJudgeStatus?: JudgeStatus;
  onJumpToDeck: (modelId: string) => void;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

const ScorecardSpeedRow = memo(function ScorecardSpeedRow({
  slot,
  isLive,
  snapshotStream,
  snapshotBlindMode,
  snapshotJudgeStatus,
  onJumpToDeck,
  onOpenCodeInCanvas,
}: ScorecardSpeedRowProps) {
  const dispatch = useAppDispatch();
  const liveStream = useAppSelector((state) =>
    isLive ? selectModelStream(slot.modelId)(state) : undefined,
  );
  const liveBlindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const liveJudgeStatus = useAppSelector((state) => state.arenaStream.judge.status);
  const pinnedResponseId = useAppSelector(
    (state) => state.arenaConfig.pinnedResponseId,
  );

  const stream =
    (isLive ? liveStream : snapshotStream) ?? IDLE_MODEL_STREAM;
  const blindMode = isLive ? liveBlindMode : (snapshotBlindMode ?? false);
  const judgeStatus = isLive ? liveJudgeStatus : (snapshotJudgeStatus ?? "idle");

  const hideIdentity = isContenderIdentityHidden(blindMode, judgeStatus);
  const label = hideIdentity ? slot.blindLabel : getArenaModelLabel(slot.modelId);
  const tone = getSlotTone(slot.slotIndex);
  const isWinner = slot.rank === 1;
  const isPinned = pinnedResponseId === slot.modelId;

  // Reference scales keep each contender row independent so streaming never triggers cross-row layout churn
  const ttftScale =
    stream.ttftMs !== null
      ? Math.max(0.08, Math.min(1, stream.ttftMs / 1500))
      : 0.06;
  const totalScale =
    stream.totalMs !== null
      ? Math.max(0.1, Math.min(1, stream.totalMs / 6000))
      : stream.status === "streaming"
        ? 0.45
        : 0.06;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border p-3.5 transition-colors",
        isWinner
          ? "border-gemini-success/40 bg-gemini-surface"
          : "border-gemini-border/80 bg-gemini-surface-elevated/80",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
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
          <span className="truncate text-sm font-medium text-gemini-text">
            {label}
          </span>
          {hideIdentity && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gemini-surface px-2 py-0.5 text-xs text-gemini-text-subtle">
              <EyeOff className="size-3" />
              Blind
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenCodeInCanvas && stream.text.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onOpenCodeInCanvas(stream.text, "markdown")}
              className="rounded-full text-xs text-gemini-text-muted hover:text-gemini-text"
            >
              <PanelRightOpen className="size-3" />
              <span>Canvas</span>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => dispatch(pinResponse(slot.modelId))}
            className={cn(
              "rounded-full text-xs",
              isPinned
                ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                : "text-gemini-text-muted hover:text-gemini-text",
            )}
          >
            <Pin className="size-3" />
            <span>{isPinned ? "Pinned" : "Pin"}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onJumpToDeck(slot.modelId)}
            className="rounded-full border-gemini-border text-xs text-gemini-text"
          >
            <span>Read</span>
            <ArrowUpRight className="size-3" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-gemini-text-muted">
            <span className="inline-flex items-center gap-1">
              <Zap className="size-3 text-gemini-brand-yellow" />
              TTFT
            </span>
            <span className="font-medium tabular-nums text-gemini-text">
              {formatMsCompact(stream.ttftMs)}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-gemini-border/40">
            <div
              className="h-full w-full origin-left bg-gemini-brand-yellow transition-transform duration-200"
              style={{ transform: `scaleX(${ttftScale})` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-gemini-text-muted">
            <span>Total Time</span>
            <span className="font-medium tabular-nums text-gemini-text">
              {formatMsToSeconds(stream.totalMs)}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-gemini-border/40">
            <div
              className={cn(
                "h-full w-full origin-left transition-transform duration-200",
                isWinner ? "bg-gemini-success" : tone.barClass,
              )}
              style={{ transform: `scaleX(${totalScale})` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-gemini-surface/70 px-3 py-1.5 text-xs">
          <span className="text-gemini-text-muted">Tokens</span>
          <span className="font-medium tabular-nums text-gemini-text">
            {stream.usage
              ? `${stream.usage.inputTokens ?? 0} in / ${stream.usage.outputTokens ?? 0} out`
              : stream.status === "streaming"
                ? `~${Math.max(1, Math.round(stream.text.length / 4))} out`
                : "—"}
          </span>
        </div>
      </div>
    </div>
  );
});

interface ArenaScorecardViewProps {
  slots: StageDisplaySlot[];
  isLive: boolean;
  snapshotByModel?: Record<string, ModelStream>;
  snapshotBlindMode?: boolean;
  judgeStatus: JudgeStatus;
  verdict: JudgeVerdict | null;
  onJumpToDeck: (modelId: string) => void;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

export function ArenaScorecardView({
  slots,
  isLive,
  snapshotByModel,
  snapshotBlindMode,
  judgeStatus,
  verdict,
  onJumpToDeck,
  onOpenCodeInCanvas,
}: ArenaScorecardViewProps) {
  return (
    <div className="animate-gemini-enter space-y-4">
      <section className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gemini-text-subtle">
          Speed & Token Telemetry
        </h4>
        <div className="space-y-2.5">
          {slots.map((slot) => (
            <ScorecardSpeedRow
              key={slot.modelId}
              slot={slot}
              isLive={isLive}
              snapshotStream={snapshotByModel?.[slot.modelId]}
              snapshotBlindMode={snapshotBlindMode}
              snapshotJudgeStatus={judgeStatus}
              onJumpToDeck={onJumpToDeck}
              onOpenCodeInCanvas={onOpenCodeInCanvas}
            />
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gemini-text-subtle">
          Blind Judge Rubric Breakdown
        </h4>

        {judgeStatus === "done" && verdict ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {slots.map((slot) => {
              const ranking = slot.ranking;
              const isWinner = slot.rank === 1;
              const tone = getSlotTone(slot.slotIndex);
              const accuracy = ranking?.accuracyScore ?? 0;
              const clarity = ranking?.clarityScore ?? 0;
              const combined = accuracy + clarity;

              return (
                <article
                  key={slot.modelId}
                  className={cn(
                    "flex flex-col justify-between gap-3 rounded-3xl border p-4",
                    isWinner
                      ? "border-gemini-success/45 bg-gemini-surface"
                      : "border-gemini-border bg-gemini-surface-elevated",
                  )}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          isWinner
                            ? "bg-gemini-success/15 text-gemini-success"
                            : "bg-gemini-surface text-gemini-text-muted",
                        )}
                      >
                        {isWinner && <Trophy className="size-3" />}
                        <span>Rank #{slot.rank ?? slot.slotIndex + 1}</span>
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-gemini-text">
                        {combined}/20
                      </span>
                    </div>

                    <div>
                      <h5 className="text-sm font-medium text-gemini-text">
                        {getArenaModelLabel(slot.modelId)}
                      </h5>
                      <p className="text-xs text-gemini-text-subtle">
                        Blind slot {getSlotLetter(slot.slotIndex)}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-gemini-text-muted">Accuracy</span>
                          <span className="font-medium tabular-nums text-gemini-text">
                            {accuracy}/10
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-gemini-border/40">
                          <div
                            className="h-full w-full origin-left bg-gemini-brand-blue transition-transform duration-300"
                            style={{ transform: `scaleX(${accuracy / 10})` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-gemini-text-muted">Clarity</span>
                          <span className="font-medium tabular-nums text-gemini-text">
                            {clarity}/10
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-gemini-border/40">
                          <div
                            className={cn(
                              "h-full w-full origin-left transition-transform duration-300",
                              tone.barClass,
                            )}
                            style={{ transform: `scaleX(${clarity / 10})` }}
                          />
                        </div>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-gemini-text-muted">
                      {ranking?.rationale ?? "No rationale recorded."}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => onJumpToDeck(slot.modelId)}
                    className="w-full rounded-full text-xs"
                  >
                    Inspect Full Output
                  </Button>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl border border-gemini-border/80 bg-gemini-surface/70 px-4 py-6 text-center text-sm text-gemini-text-muted">
            {judgeStatus === "evaluating"
              ? "Blind Judge is calculating accuracy and clarity scores..."
              : judgeStatus === "error"
                ? "Judge rubric unavailable for this run."
                : "Rubric scores unlock once all contenders finish streaming."}
          </div>
        )}
      </section>
    </div>
  );
}
