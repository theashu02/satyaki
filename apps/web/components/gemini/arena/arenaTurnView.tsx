"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { Trophy } from "lucide-react";
import { Skeleton } from "@repo/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { useHorizontalSwipe } from "@/hooks/useHorizontalSwipe";
import type { ArenaTurnSnapshot } from "@/types/gemini";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { useAppSelector } from "@/store/hooks";
import { cn } from "@repo/ui/utils";
import { ArenaLensToolbar } from "./arenaLensToolbar";
import { ArenaModelCard } from "./arenaModelCard";
import { ArenaTelemetryRail } from "./arenaTelemetryRail";
import {
  buildStageSlots,
  getSlotLetter,
  getTurnSourceModels,
  isContenderIdentityHidden,
  type ArenaLensMode,
} from "./arenaTypes";
import { ArenaVerdictBanner } from "./arenaVerdictBanner";

const ArenaDeckView = dynamic(
  () => import("./arenaDeckView").then((mod) => mod.ArenaDeckView),
  { loading: () => <Skeleton className="h-80 w-full rounded-3xl" /> },
);

const ArenaScorecardView = dynamic(
  () => import("./arenaScorecardView").then((mod) => mod.ArenaScorecardView),
  { loading: () => <Skeleton className="h-64 w-full rounded-3xl" /> },
);

interface ArenaTurnViewProps {
  messageId: string;
  snapshot?: ArenaTurnSnapshot;
  onOpenCodeInCanvas?: (code: string, language: string) => void;
}

const DESKTOP_MEDIA_QUERY = "(min-width: 768px)";

function subscribeDesktopMedia(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
}

function getDesktopMediaSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function getDesktopMediaServerSnapshot(): boolean {
  return true;
}

export function ArenaTurnView({
  messageId,
  snapshot,
  onOpenCodeInCanvas,
}: ArenaTurnViewProps) {
  const isDesktopViewport = useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopMediaSnapshot,
    getDesktopMediaServerSnapshot,
  );
  const isLive = useAppSelector(
    (state) => state.arenaStream.activeMessageId === messageId,
  );
  const liveModels = useAppSelector((state) => state.arenaConfig.selectedModels);
  const liveBlindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const liveJudge = useAppSelector((state) => state.arenaStream.judge);
  const isStreaming = useAppSelector((state) => state.arenaStream.isStreaming);

  const models = useMemo(
    () => getTurnSourceModels(isLive, liveModels, snapshot),
    [isLive, liveModels, snapshot],
  );

  const effectiveBlindMode = isLive
    ? liveBlindMode
    : (snapshot?.blindMode ?? false);
  const effectiveJudge = isLive
    ? liveJudge
    : (snapshot?.judge ?? { status: "idle" as const, verdict: null });

  const slots = useMemo(
    () =>
      buildStageSlots(
        models,
        effectiveJudge.status,
        effectiveJudge.verdict,
      ),
    [models, effectiveJudge.status, effectiveJudge.verdict],
  );

  const [lens, setLens] = useState<ArenaLensMode>("stage");
  const [focusedModelId, setFocusedModelId] = useState<string | null>(null);
  const [mobileStackMode, setMobileStackMode] = useState(false);

  const resolvedFocusedModelId = useMemo(() => {
    if (focusedModelId && models.includes(focusedModelId)) {
      return focusedModelId;
    }
    return slots[0]?.modelId ?? null;
  }, [focusedModelId, models, slots]);

  const activeMobileSlot =
    slots.find((item) => item.modelId === resolvedFocusedModelId) ?? slots[0];
  const hideIdentity = isContenderIdentityHidden(
    effectiveBlindMode,
    effectiveJudge.status,
  );

  const winnerSlot =
    effectiveJudge.status === "done"
      ? slots.find((item) => item.rank === 1) ?? null
      : null;
  const runnerUpSlots =
    winnerSlot !== null
      ? slots.filter((item) => item.modelId !== winnerSlot.modelId)
      : [];

  const handleJumpToDeck = (modelId: string) => {
    setFocusedModelId(modelId);
    setLens("deck");
  };

  const handleStageSwipe = useCallback(
    (delta: 1 | -1) => {
      if (slots.length < 2) return;
      const currentIdx = Math.max(
        0,
        slots.findIndex((item) => item.modelId === resolvedFocusedModelId),
      );
      const nextSlot = slots[(currentIdx + delta + slots.length) % slots.length];
      if (nextSlot) {
        setFocusedModelId(nextSlot.modelId);
      }
    },
    [resolvedFocusedModelId, slots],
  );

  const { onTouchStart: handleStageSwipeStart, onTouchEnd: handleStageSwipeEnd } =
    useHorizontalSwipe({
      enabled: !mobileStackMode && slots.length >= 2,
      onSwipe: handleStageSwipe,
    });

  const snapshotWinnerText =
    !isLive && effectiveJudge.verdict
      ? snapshot?.byModel[effectiveJudge.verdict.winnerModel]?.text
      : undefined;

  return (
    <div className="w-full min-w-0 space-y-3.5">
      <ArenaTelemetryRail
        slots={slots}
        isLive={isLive}
        snapshotByModel={snapshot?.byModel}
        snapshotBlindMode={effectiveBlindMode}
        snapshotJudgeStatus={effectiveJudge.status}
        focusedModelId={resolvedFocusedModelId}
        onFocusModel={setFocusedModelId}
      />

      <ArenaLensToolbar
        lens={lens}
        onLensChange={setLens}
        blindMode={effectiveBlindMode}
        judgeDone={effectiveJudge.status === "done"}
        mobileStackMode={mobileStackMode}
        onToggleMobileStackMode={() => setMobileStackMode((prev) => !prev)}
      />

      <ArenaVerdictBanner
        judge={effectiveJudge}
        blindMode={effectiveBlindMode}
        isLive={isLive}
        isStreaming={isLive && isStreaming}
        snapshotWinnerText={snapshotWinnerText}
        focusedModelId={resolvedFocusedModelId}
        onFocusModel={setFocusedModelId}
        onOpenScorecard={() => setLens("scorecard")}
        onOpenCodeInCanvas={onOpenCodeInCanvas}
      />

      {lens === "stage" && (
        <>
          {/* Mobile interactive focus dock + swipe reader (< md only, prevents duplicate ArenaModelCard mounts) */}
          {!isDesktopViewport && !mobileStackMode && activeMobileSlot ? (
            <div
              className="space-y-2.5"
              onTouchStart={handleStageSwipeStart}
              onTouchEnd={handleStageSwipeEnd}
            >
              <Tabs
                value={activeMobileSlot.modelId}
                onValueChange={(nextModelId) => setFocusedModelId(nextModelId)}
              >
                <TabsList
                  className="no-scrollbar flex h-auto w-full justify-start gap-1.5 overflow-x-auto bg-transparent p-0 pb-0.5"
                  aria-label="Mobile contender switcher"
                >
                  {slots.map((slot) => {
                    const title = hideIdentity
                      ? slot.blindLabel
                      : getArenaModelLabel(slot.modelId);
                    return (
                      <TabsTrigger
                        key={slot.modelId}
                        value={slot.modelId}
                        className={cn(
                          "h-auto flex-none shrink-0 gap-1.5 rounded-full border border-gemini-border bg-gemini-surface px-3 py-1.5 text-xs font-medium text-gemini-text-muted",
                          slot.rank === 1
                            ? "data-active:border-gemini-success/50 data-active:bg-gemini-success/15 data-active:text-gemini-success dark:data-active:border-gemini-success/50 dark:data-active:bg-gemini-success/15 dark:data-active:text-gemini-success"
                            : "data-active:border-gemini-accent/40 data-active:bg-gemini-surface-active data-active:text-gemini-surface-active-fg dark:data-active:border-gemini-accent/40 dark:data-active:bg-gemini-surface-active",
                        )}
                      >
                        {slot.rank === 1 ? (
                          <Trophy className="size-3" />
                        ) : (
                          <span>
                            {slot.rank !== null
                              ? `#${slot.rank}`
                              : getSlotLetter(slot.slotIndex)}
                          </span>
                        )}
                        <span className="max-w-36 truncate">{title}</span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </Tabs>

              <ArenaModelCard
                modelId={activeMobileSlot.modelId}
                slotIndex={activeMobileSlot.slotIndex}
                blindLabel={activeMobileSlot.blindLabel}
                isLive={isLive}
                snapshotStream={snapshot?.byModel[activeMobileSlot.modelId]}
                snapshotBlindMode={effectiveBlindMode}
                snapshotJudgeStatus={effectiveJudge.status}
                snapshotRanking={activeMobileSlot.ranking}
                variant={activeMobileSlot.rank === 1 ? "crown" : "grid"}
                isFocused
                judgeSummary={
                  activeMobileSlot.rank === 1
                    ? effectiveJudge.verdict?.summary
                    : undefined
                }
                onOpenCodeInCanvas={onOpenCodeInCanvas}
              />
            </div>
          ) : (
            /* Stacked mobile view OR Adaptive Desktop/Tablet Stage */
            <div>
              {winnerSlot ? (
                <div className="space-y-3.5">
                  <ArenaModelCard
                    key={winnerSlot.modelId}
                    modelId={winnerSlot.modelId}
                    slotIndex={winnerSlot.slotIndex}
                    blindLabel={winnerSlot.blindLabel}
                    isLive={isLive}
                    snapshotStream={snapshot?.byModel[winnerSlot.modelId]}
                    snapshotBlindMode={effectiveBlindMode}
                    snapshotJudgeStatus={effectiveJudge.status}
                    snapshotRanking={winnerSlot.ranking}
                    variant="crown"
                    isFocused={resolvedFocusedModelId === winnerSlot.modelId}
                    judgeSummary={effectiveJudge.verdict?.summary}
                    onOpenCodeInCanvas={onOpenCodeInCanvas}
                  />

                  {runnerUpSlots.length > 0 && (
                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                      {runnerUpSlots.map((slot) => (
                        <ArenaModelCard
                          key={slot.modelId}
                          modelId={slot.modelId}
                          slotIndex={slot.slotIndex}
                          blindLabel={slot.blindLabel}
                          isLive={isLive}
                          snapshotStream={snapshot?.byModel[slot.modelId]}
                          snapshotBlindMode={effectiveBlindMode}
                          snapshotJudgeStatus={effectiveJudge.status}
                          snapshotRanking={slot.ranking}
                          variant="grid"
                          isFocused={resolvedFocusedModelId === slot.modelId}
                          onOpenCodeInCanvas={onOpenCodeInCanvas}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                  {slots.map((slot) => (
                    <ArenaModelCard
                      key={slot.modelId}
                      modelId={slot.modelId}
                      slotIndex={slot.slotIndex}
                      blindLabel={slot.blindLabel}
                      isLive={isLive}
                      snapshotStream={snapshot?.byModel[slot.modelId]}
                      snapshotBlindMode={effectiveBlindMode}
                      snapshotJudgeStatus={effectiveJudge.status}
                      snapshotRanking={slot.ranking}
                      variant="grid"
                      isFocused={resolvedFocusedModelId === slot.modelId}
                      onOpenCodeInCanvas={onOpenCodeInCanvas}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {lens === "deck" && resolvedFocusedModelId && (
        <ArenaDeckView
          slots={slots}
          activeModelId={resolvedFocusedModelId}
          onActiveModelChange={setFocusedModelId}
          isLive={isLive}
          snapshotByModel={snapshot?.byModel}
          snapshotBlindMode={effectiveBlindMode}
          snapshotJudgeStatus={effectiveJudge.status}
          onOpenCodeInCanvas={onOpenCodeInCanvas}
        />
      )}

      {lens === "scorecard" && (
        <ArenaScorecardView
          slots={slots}
          isLive={isLive}
          snapshotByModel={snapshot?.byModel}
          snapshotBlindMode={effectiveBlindMode}
          judgeStatus={effectiveJudge.status}
          verdict={effectiveJudge.verdict}
          onJumpToDeck={handleJumpToDeck}
          onOpenCodeInCanvas={onOpenCodeInCanvas}
        />
      )}
    </div>
  );
}
