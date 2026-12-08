"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  EyeOff,
  Maximize2,
  Minimize2,
  PanelRightOpen,
  Pin,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { useClipboardCopy } from "@/hooks/useClipboardCopy";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { pinResponse } from "@/store/arenaConfigSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  selectModelStream,
  type JudgeStatus,
  type ModelStream,
} from "@/store/arenaStreamSlice";
import type { JudgeRanking } from "@satyaki/types";
import { cn } from "@repo/ui/utils";
import { MarkdownContent } from "@/components/arena/MarkdownContent";
import { TooltipIconButton } from "../shared/tooltipIconButton";
import {
  IDLE_MODEL_STREAM,
  formatMsToSeconds,
  getSlotLetter,
  getSlotTone,
  isContenderIdentityHidden,
} from "./arenaTypes";

export type ArenaCardVariant = "grid" | "crown" | "spotlight";

interface ArenaModelCardProps {
  modelId: string;
  slotIndex: number;
  blindLabel: string;
  isLive: boolean;
  snapshotStream?: ModelStream;
  snapshotBlindMode?: boolean;
  snapshotJudgeStatus?: JudgeStatus;
  snapshotRanking?: JudgeRanking;
  variant?: ArenaCardVariant;
  isFocused?: boolean;
  judgeSummary?: string;
  onFocusModel?: (modelId: string) => void;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

export const ArenaModelCard = memo(function ArenaModelCard({
  modelId,
  slotIndex,
  blindLabel,
  isLive,
  snapshotStream,
  snapshotBlindMode,
  snapshotJudgeStatus,
  snapshotRanking,
  variant = "grid",
  isFocused = false,
  judgeSummary,
  onOpenCodeInCanvas,
}: ArenaModelCardProps) {
  const dispatch = useAppDispatch();
  const { copied, copyText } = useClipboardCopy(1600);
  const [expanded, setExpanded] = useState(false);

  // Per-card selector isolation: subscribes strictly to this model's stream entry when live
  const liveStream = useAppSelector((state) =>
    isLive ? selectModelStream(modelId)(state) : undefined,
  );
  const liveBlindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const pinnedResponseId = useAppSelector(
    (state) => state.arenaConfig.pinnedResponseId,
  );
  const liveJudgeStatus = useAppSelector((state) => state.arenaStream.judge.status);
  const liveRanking = useAppSelector((state) =>
    isLive
      ? state.arenaStream.judge.verdict?.rankings.find(
          (item) => item.modelId === modelId,
        )
      : undefined,
  );

  const stream =
    (isLive ? liveStream : snapshotStream) ?? IDLE_MODEL_STREAM;
  const blindMode = isLive ? liveBlindMode : (snapshotBlindMode ?? false);
  const judgeStatus = isLive ? liveJudgeStatus : (snapshotJudgeStatus ?? "idle");
  const ranking = isLive ? liveRanking : snapshotRanking;

  const hideIdentity = isContenderIdentityHidden(blindMode, judgeStatus);
  const realModelName = getArenaModelLabel(modelId);
  const displayName = hideIdentity ? blindLabel : realModelName;
  const isWinner = ranking?.rank === 1;
  const isPinned = pinnedResponseId === modelId;
  const tone = getSlotTone(slotIndex);

  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const rafIdRef = useRef<number | null>(null);

  const handleBodyScroll = useCallback(() => {
    const container = scrollBodyRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 32;
  }, []);

  useEffect(() => {
    if (!isLive || stream.status !== "streaming" || !shouldAutoScrollRef.current) {
      return;
    }
    const container = scrollBodyRef.current;
    if (!container) return;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = requestAnimationFrame(() => {
      container.scrollTop = container.scrollHeight;
      rafIdRef.current = null;
    });

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isLive, stream.status, stream.text]);

  const handleOpenInCanvas = useCallback(() => {
    if (!stream.text || !onOpenCodeInCanvas) return;
    onOpenCodeInCanvas(stream.text, "markdown");
  }, [onOpenCodeInCanvas, stream.text]);

  const handleTogglePin = useCallback(() => {
    dispatch(pinResponse(modelId));
  }, [dispatch, modelId]);

  const canExpand = variant !== "spotlight";
  const bodyHeightClass =
    variant === "spotlight" || expanded
      ? "max-h-none"
      : variant === "crown"
        ? "max-h-136"
        : "max-h-104";

  return (
    <article
      className={cn(
        "animate-gemini-podium flex min-w-0 flex-col overflow-hidden rounded-3xl border transition-colors",
        variant === "crown"
          ? "border-gemini-success/50 bg-gemini-surface shadow-gemini-elevated"
          : isFocused
            ? cn("bg-gemini-surface-elevated shadow-gemini-composer", tone.activeBorderClass)
            : "border-gemini-border bg-gemini-surface-elevated/90 shadow-gemini-composer hover:border-gemini-outline/70",
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-gemini-border/70 px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {ranking && judgeStatus === "done" ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                isWinner
                  ? "bg-gemini-success/15 text-gemini-success"
                  : "bg-gemini-surface text-gemini-text-muted",
              )}
            >
              {isWinner && <Trophy className="size-3" />}
              <span>{isWinner ? "#1 Winner" : `#${ranking.rank}`}</span>
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex size-6 items-center justify-center rounded-full border text-xs font-semibold",
                tone.badgeClass,
              )}
            >
              {getSlotLetter(slotIndex)}
            </span>
          )}

          <div className="flex min-w-0 items-center gap-2">
            <h3 className="truncate text-sm font-medium text-gemini-text">
              {displayName}
            </h3>

            {hideIdentity && (
              <span className="relative inline-flex items-center gap-1 overflow-hidden rounded-full border border-gemini-border bg-gemini-surface px-2 py-0.5 text-xs text-gemini-text-muted">
                <span
                  aria-hidden="true"
                  className="animate-gemini-shimmer pointer-events-none absolute inset-0 w-1/2 bg-linear-to-r from-transparent via-gemini-accent/15 to-transparent"
                />
                <EyeOff className="relative size-3" />
                <span className="relative">Sealed</span>
              </span>
            )}

            {blindMode && judgeStatus === "done" && (
              <span className="hidden rounded-full bg-gemini-brand-purple/12 px-2 py-0.5 text-xs font-medium text-gemini-brand-purple sm:inline-flex">
                Was {blindLabel}
              </span>
            )}
          </div>

          {stream.status === "streaming" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gemini-surface-active px-2 py-0.5 text-xs font-medium text-gemini-surface-active-fg">
              <span className="size-1.5 animate-pulse rounded-full bg-gemini-accent" />
              Streaming
            </span>
          )}
          {stream.status === "error" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gemini-brand-red/15 px-2 py-0.5 text-xs font-medium text-gemini-brand-red">
              <AlertCircle className="size-3" />
              Failed
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden items-center gap-1 rounded-full border border-gemini-border/70 bg-gemini-surface px-2 py-0.5 text-xs tabular-nums text-gemini-text-muted sm:inline-flex">
            <Zap className="size-3 text-gemini-brand-yellow" />
            {stream.ttftMs !== null ? `${Math.round(stream.ttftMs)}ms` : "—"}
          </span>

          <span className="rounded-full border border-gemini-border/70 bg-gemini-surface px-2 py-0.5 text-xs tabular-nums text-gemini-text-muted">
            {formatMsToSeconds(stream.totalMs)}
          </span>

          {onOpenCodeInCanvas && stream.text.length > 0 && (
            <TooltipIconButton
              tooltip="Open response in Canvas"
              size="icon-sm"
              onClick={handleOpenInCanvas}
              aria-label={`Open ${displayName} response in Canvas`}
              className="rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              <PanelRightOpen className="size-3.5" />
            </TooltipIconButton>
          )}

          {canExpand && stream.text.length > 0 && (
            <TooltipIconButton
              tooltip={expanded ? "Compact height" : "Expand full response"}
              size="icon-sm"
              onClick={() => setExpanded((prev) => !prev)}
              aria-label={expanded ? "Compact response height" : "Expand response height"}
              className="rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              {expanded ? (
                <Minimize2 className="size-3.5" />
              ) : (
                <Maximize2 className="size-3.5" />
              )}
            </TooltipIconButton>
          )}

          <TooltipIconButton
            tooltip={copied ? "Copied" : "Copy response"}
            size="icon-sm"
            disabled={!stream.text}
            onClick={() => void copyText(stream.text)}
            aria-label={`Copy ${displayName} response`}
            className="rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            {copied ? (
              <Check className="size-3.5 text-gemini-success" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </TooltipIconButton>

          <TooltipIconButton
            tooltip={isPinned ? "Unpin contender" : "Pin your favorite"}
            size="icon-sm"
            aria-pressed={isPinned}
            onClick={handleTogglePin}
            aria-label={isPinned ? `Unpin ${displayName}` : `Pin ${displayName}`}
            className={cn(
              "rounded-full",
              isPinned
                ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
            )}
          >
            <Pin className="size-3.5" />
          </TooltipIconButton>
        </div>
      </header>

      {variant === "crown" && judgeSummary && (
        <div className="flex items-start gap-2.5 border-b border-gemini-success/20 bg-gemini-success/8 px-4 py-2.5 text-xs text-gemini-text">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-gemini-success" />
          <p className="leading-relaxed text-gemini-text-muted">
            <span className="font-medium text-gemini-text">Judge crown note: </span>
            {judgeSummary}
          </p>
        </div>
      )}

      <div
        ref={scrollBodyRef}
        onScroll={handleBodyScroll}
        className={cn(
          "gemini-scrollbar min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3.5",
          bodyHeightClass,
        )}
      >
        {stream.status === "error" ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-gemini-brand-red/30 bg-gemini-brand-red/10 px-3.5 py-3 text-sm text-gemini-text">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-gemini-brand-red" />
            <span>{stream.error ?? "Model failed to complete response."}</span>
          </div>
        ) : stream.text ? (
          <MarkdownContent
            content={stream.text}
            onOpenCodeInCanvas={onOpenCodeInCanvas}
          />
        ) : (
          <div className="space-y-2.5 py-2" aria-label="Waiting for tokens">
            <div className="flex items-center gap-2 text-xs text-gemini-text-muted">
              <span className="size-2 animate-pulse rounded-full bg-gemini-accent" />
              <span>
                {stream.status === "streaming"
                  ? "Receiving first tokens..."
                  : "Standby..."}
              </span>
            </div>
            <div className="h-3 w-4/5 rounded-full bg-gemini-surface" />
            <div className="h-3 w-3/5 rounded-full bg-gemini-surface" />
          </div>
        )}
      </div>

      {(ranking || stream.usage || (variant === "crown" && onOpenCodeInCanvas)) && (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-gemini-border/70 bg-gemini-surface/60 px-4 py-2.5 text-xs text-gemini-text-muted">
          <div className="min-w-0 flex-1">
            {ranking && judgeStatus === "done" ? (
              <p className="line-clamp-2 text-gemini-text-muted">
                <span className="font-medium text-gemini-text">Verdict: </span>
                {ranking.rationale}
              </p>
            ) : (
              <span className="text-gemini-text-subtle">
                {stream.status === "done"
                  ? "Completed generation"
                  : "Streaming response..."}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            {ranking && judgeStatus === "done" && (
              <>
                <span className="rounded-full bg-gemini-surface-active/70 px-2 py-0.5 font-medium text-gemini-surface-active-fg">
                  Acc {ranking.accuracyScore}/10
                </span>
                <span className="rounded-full bg-gemini-surface px-2 py-0.5 font-medium text-gemini-text">
                  Clr {ranking.clarityScore}/10
                </span>
              </>
            )}

            {stream.usage && (
              <span className="text-gemini-text-subtle">
                {stream.usage.inputTokens ?? 0} in /{" "}
                {stream.usage.outputTokens ?? 0} out
              </span>
            )}

            {variant === "crown" && onOpenCodeInCanvas && stream.text.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={handleOpenInCanvas}
                className="rounded-full bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active/80"
              >
                <PanelRightOpen className="size-3" />
                <span>Send to Canvas</span>
              </Button>
            )}
          </div>
        </footer>
      )}
    </article>
  );
});
