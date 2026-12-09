"use client";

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

export interface UseArenaContenderStateParams {
  modelId: string;
  slotIndex: number;
  blindLabel: string;
  rank: number | null;
  isLive: boolean;
  snapshotStream?: ModelStream;
  snapshotBlindMode?: boolean;
  snapshotJudgeStatus?: JudgeStatus;
}

export interface ArenaContenderViewState {
  stream: ModelStream;
  blindMode: boolean;
  judgeStatus: JudgeStatus;
  hideIdentity: boolean;
  realModelName: string;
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
    realModelName,
    displayName,
    tone,
    isWinner: rank === 1,
  };
}
