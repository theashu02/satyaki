"use client";

import { shallowEqual } from "react-redux";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { useAppSelector } from "@/store/hooks";
import {
  selectModelStream,
  type JudgeStatus,
  type ModelStream,
} from "@/store/arenaStreamSlice";
import {
  IDLE_MODEL_STREAM,
  getSlotTone,
  isContenderIdentityHidden,
  type SlotToneConfig,
} from "./arenaTypes";

interface UseArenaContenderStateParams {
  modelId: string;
  slotIndex: number;
  blindLabel: string;
  rank: number | null;
  isLive: boolean;
  snapshotStream?: ModelStream;
  snapshotBlindMode?: boolean;
  snapshotJudgeStatus?: JudgeStatus;
}

export interface ArenaContenderMetaViewState {
  status: ModelStream["status"];
  ttftMs: number | null;
  totalMs: number | null;
  usage?: ModelStream["usage"];
  error?: string;
  hasText: boolean;
  blindMode: boolean;
  judgeStatus: JudgeStatus;
  hideIdentity: boolean;
  displayName: string;
  tone: SlotToneConfig;
  isWinner: boolean;
}

export function useArenaContenderMetaState({
  modelId,
  slotIndex,
  blindLabel,
  rank,
  isLive,
  snapshotStream,
  snapshotBlindMode,
  snapshotJudgeStatus,
}: UseArenaContenderStateParams): ArenaContenderMetaViewState {
  const liveMeta = useAppSelector((state) => {
    if (!isLive) return null;
    const s = state.arenaStream.byModel[modelId] ?? IDLE_MODEL_STREAM;
    return {
      status: s.status,
      ttftMs: s.ttftMs,
      totalMs: s.totalMs,
      usage: s.usage,
      error: s.error,
      hasText: s.text.length > 0,
    };
  }, shallowEqual);
  const liveBlindMode = useAppSelector((state) =>
    isLive ? state.arenaConfig.blindMode : undefined,
  );
  const liveJudgeStatus = useAppSelector((state) =>
    isLive ? state.arenaStream.judge.status : undefined,
  );

  const fallback = snapshotStream ?? IDLE_MODEL_STREAM;
  const meta = isLive && liveMeta
    ? liveMeta
    : {
        status: fallback.status,
        ttftMs: fallback.ttftMs,
        totalMs: fallback.totalMs,
        usage: fallback.usage,
        error: fallback.error,
        hasText: fallback.text.length > 0,
      };
  const blindMode = isLive
    ? (liveBlindMode ?? false)
    : (snapshotBlindMode ?? false);
  const judgeStatus = isLive
    ? (liveJudgeStatus ?? "idle")
    : (snapshotJudgeStatus ?? "idle");

  const hideIdentity = isContenderIdentityHidden(blindMode, judgeStatus);
  const realModelName = getArenaModelLabel(modelId);
  const displayName = hideIdentity ? blindLabel : realModelName;
  const tone = getSlotTone(slotIndex);

  return {
    ...meta,
    blindMode,
    judgeStatus,
    hideIdentity,
    displayName,
    tone,
    isWinner: rank === 1,
  };
}

interface ArenaContenderViewState {
  stream: ModelStream;
  blindMode: boolean;
  judgeStatus: JudgeStatus;
  hideIdentity: boolean;
  displayName: string;
  tone: SlotToneConfig;
  isWinner: boolean;
}

export function useArenaContenderState({
  modelId,
  slotIndex,
  blindLabel,
  rank,
  isLive,
  snapshotStream,
  snapshotBlindMode,
  snapshotJudgeStatus,
}: UseArenaContenderStateParams): ArenaContenderViewState {
  const liveStream = useAppSelector((state) =>
    isLive ? selectModelStream(modelId)(state) : undefined,
  );
  const liveBlindMode = useAppSelector((state) =>
    isLive ? state.arenaConfig.blindMode : undefined,
  );
  const liveJudgeStatus = useAppSelector((state) =>
    isLive ? state.arenaStream.judge.status : undefined,
  );

  const stream = (isLive ? liveStream : snapshotStream) ?? IDLE_MODEL_STREAM;
  const blindMode = isLive
    ? (liveBlindMode ?? false)
    : (snapshotBlindMode ?? false);
  const judgeStatus = isLive
    ? (liveJudgeStatus ?? "idle")
    : (snapshotJudgeStatus ?? "idle");

  const hideIdentity = isContenderIdentityHidden(blindMode, judgeStatus);
  const realModelName = getArenaModelLabel(modelId);
  const displayName = hideIdentity ? blindLabel : realModelName;
  const tone = getSlotTone(slotIndex);

  return {
    stream,
    blindMode,
    judgeStatus,
    hideIdentity,
    displayName,
    tone,
    isWinner: rank === 1,
  };
}
