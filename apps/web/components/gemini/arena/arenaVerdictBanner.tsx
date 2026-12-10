"use client";

import { memo } from "react";
import { AlertCircle, BarChart3, PanelRightOpen, Sparkles, Trophy } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { getArenaModelLabel } from "@/lib/arena/constants";
import type { ArenaStreamState } from "@/store/arenaStreamSlice";
import { selectModelStream } from "@/store/arenaStreamSlice";
import { useAppSelector } from "@/store/hooks";
import type { JudgeRanking } from "@satyaki/types";
import { cn } from "@repo/ui/utils";

interface WinnerCanvasActionProps {
  winnerModelId: string;
  isLive: boolean;
  snapshotText?: string;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

const WinnerCanvasAction = memo(function WinnerCanvasAction({
  winnerModelId,
  isLive,
  snapshotText,
  onOpenCodeInCanvas,
}: WinnerCanvasActionProps) {
  const liveText = useAppSelector((state) =>
    isLive ? (selectModelStream(winnerModelId)(state)?.text ?? "") : "",
  );
  const text = isLive ? liveText : (snapshotText ?? "");
  if (!text || !onOpenCodeInCanvas) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      onClick={() => onOpenCodeInCanvas(text, "markdown")}
      className="rounded-full border-gemini-success/35 bg-gemini-surface-elevated text-gemini-text hover:bg-gemini-surface"
    >
      <PanelRightOpen className="size-3 text-gemini-success" />
      <span>Winner to Canvas</span>
    </Button>
  );
});

interface ArenaVerdictBannerProps {
  judge: ArenaStreamState["judge"];
  blindMode: boolean;
  isLive: boolean;
  isStreaming: boolean;
  snapshotWinnerText?: string;
  focusedModelId?: string | null;
  onFocusModel?: (modelId: string) => void;
  onOpenScorecard?: () => void;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

export function ArenaVerdictBanner({
  judge,
  blindMode,
  isLive,
  isStreaming,
  snapshotWinnerText,
  focusedModelId,
  onFocusModel,
  onOpenScorecard,
  onOpenCodeInCanvas,
}: ArenaVerdictBannerProps) {
  if (judge.status === "idle") {
    if (!isStreaming) return null;

    return (
      <div className="flex items-center gap-2.5 rounded-2xl border border-gemini-border/80 bg-gemini-surface/75 px-4 py-2.5 text-xs text-gemini-text-muted">
        <span className="size-2 animate-pulse rounded-full bg-gemini-accent" />
        <span>
          Streaming 3 contenders in parallel ·{" "}
          {blindMode
            ? "Identities sealed until Blind Judge grades responses"
            : "Blind Judge standing by"}
        </span>
      </div>
    );
  }

  if (judge.status === "evaluating") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-gemini-accent/35 bg-gemini-surface-active/45 px-4 py-3 text-sm text-gemini-text">
        <Sparkles className="animate-gemini-sparkle size-4 shrink-0 text-gemini-accent" />
        <div>
          <p className="font-medium">Blind Judge is evaluating all contenders…</p>
          <p className="text-xs text-gemini-text-muted">
            Scoring responses strictly on accuracy, completeness, and clarity with
            anonymized labels.
          </p>
        </div>
      </div>
    );
  }

  if (judge.status === "error") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-gemini-warning/40 bg-gemini-warning/10 px-4 py-3 text-sm text-gemini-text">
        <AlertCircle className="size-4 shrink-0 text-gemini-warning" />
        <div>
          <p className="font-medium">Judge evaluation unavailable</p>
          <p className="text-xs text-gemini-text-muted">
            {judge.error ?? "Model responses remain available for manual review."}
          </p>
        </div>
      </div>
    );
  }

  const verdict = judge.verdict;
  if (!verdict) return null;

  return (
    <section
      aria-label="Blind Judge verdict"
      className="animate-gemini-enter flex flex-col gap-3 rounded-3xl border border-gemini-success/40 bg-gemini-surface px-4 py-3.5 shadow-gemini-composer"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gemini-success/15 text-gemini-success">
            <Trophy className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-gemini-success">
                Winner
              </span>
              <span className="text-sm font-semibold text-gemini-text">
                {getArenaModelLabel(verdict.winnerModel)}
              </span>
              <span className="text-xs text-gemini-text-subtle">
                · Judged by {getArenaModelLabel(verdict.judgeModel)}
              </span>
              {blindMode && (
                <Badge
                  variant="secondary"
                  className="h-5 bg-gemini-brand-purple/15 px-2 text-xs font-medium text-gemini-brand-purple"
                >
                  Blind Revealed
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-gemini-text-muted">
              {verdict.summary}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <WinnerCanvasAction
            winnerModelId={verdict.winnerModel}
            isLive={isLive}
            snapshotText={snapshotWinnerText}
            onOpenCodeInCanvas={onOpenCodeInCanvas}
          />
          {onOpenScorecard && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onOpenScorecard}
              className="rounded-full text-xs text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
            >
              <BarChart3 className="size-3.5" />
              <span>X-Ray Scorecard</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {verdict.rankings.map((item: JudgeRanking) => {
          const isWinner = item.rank === 1;
          const isFocused = focusedModelId === item.modelId;
          return (
            <Button
              key={item.modelId}
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onFocusModel?.(item.modelId)}
              className={cn(
                "h-auto rounded-full px-2.5 py-1 text-xs font-normal shadow-none",
                isWinner
                  ? "border-gemini-success/35 bg-gemini-success/12 text-gemini-success hover:bg-gemini-success/20 dark:border-gemini-success/35 dark:bg-gemini-success/12"
                  : "border-gemini-border bg-gemini-surface-elevated text-gemini-text-muted hover:border-gemini-outline hover:bg-gemini-surface hover:text-gemini-text dark:border-gemini-border dark:bg-gemini-surface-elevated",
                isFocused && "ring-2 ring-gemini-accent/30",
              )}
            >
              <span className="font-semibold">#{item.rank}</span>
              <span>{getArenaModelLabel(item.modelId)}</span>
              <span className="tabular-nums text-gemini-text-subtle">
                ({item.accuracyScore}/{item.clarityScore})
              </span>
            </Button>
          );
        })}
      </div>
    </section>
  );
}
