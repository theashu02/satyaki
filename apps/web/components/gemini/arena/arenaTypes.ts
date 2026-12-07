import type { ArenaTurnSnapshot } from "@/types/gemini";
import type { JudgeRanking, JudgeVerdict } from "@satyaki/types";
import type { JudgeStatus, ModelStream } from "@/store/arenaStreamSlice";

export type ArenaLensMode = "stage" | "deck" | "scorecard";

export interface StageDisplaySlot {
  modelId: string;
  slotIndex: number;
  blindLabel: string;
  rank: number | null;
  ranking?: JudgeRanking;
}

export interface SlotToneConfig {
  badgeClass: string;
  borderClass: string;
  activeBorderClass: string;
  barClass: string;
  dotClass: string;
  textClass: string;
  glowClass: string;
}

export const SLOT_TONES: readonly SlotToneConfig[] = [
  {
    badgeClass: "bg-gemini-brand-blue/12 text-gemini-brand-blue border-gemini-brand-blue/30",
    borderClass: "border-gemini-border",
    activeBorderClass: "border-gemini-brand-blue/50",
    barClass: "bg-gemini-brand-blue",
    dotClass: "bg-gemini-brand-blue",
    textClass: "text-gemini-brand-blue",
    glowClass: "bg-gemini-brand-blue/8",
  },
  {
    badgeClass: "bg-gemini-brand-purple/12 text-gemini-brand-purple border-gemini-brand-purple/30",
    borderClass: "border-gemini-border",
    activeBorderClass: "border-gemini-brand-purple/50",
    barClass: "bg-gemini-brand-purple",
    dotClass: "bg-gemini-brand-purple",
    textClass: "text-gemini-brand-purple",
    glowClass: "bg-gemini-brand-purple/8",
  },
  {
    badgeClass: "bg-gemini-brand-cyan/12 text-gemini-brand-cyan border-gemini-brand-cyan/30",
    borderClass: "border-gemini-border",
    activeBorderClass: "border-gemini-brand-cyan/50",
    barClass: "bg-gemini-brand-cyan",
    dotClass: "bg-gemini-brand-cyan",
    textClass: "text-gemini-brand-cyan",
    glowClass: "bg-gemini-brand-cyan/8",
  },
] as const;

export const IDLE_MODEL_STREAM: ModelStream = {
  text: "",
  status: "idle",
  ttftMs: null,
  totalMs: null,
};

export function getSlotLetter(index: number): string {
  return String.fromCharCode(65 + Math.max(0, index));
}

export function getSlotTone(slotIndex: number): SlotToneConfig {
  return SLOT_TONES[slotIndex % SLOT_TONES.length] ?? SLOT_TONES[0]!;
}

export function formatMsToSeconds(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) {
    return "—";
  }
  return `${(ms / 1000).toFixed(ms >= 10000 ? 1 : 2)}s`;
}

export function formatMsCompact(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) {
    return "—";
  }
  if (ms < 1000) {
    return `${Math.round(ms)}ms`;
  }
  return `${(ms / 1000).toFixed(1)}s`;
}

export function estimateStreamProgress(stream: ModelStream): number {
  if (stream.status === "done") return 1;
  if (stream.status === "error") return 1;
  if (stream.status === "idle") return 0.04;
  // Smooth asymptotic progress curve during streaming without layout shifts
  const chars = stream.text.length;
  return Math.min(0.92, Math.max(0.1, chars / (chars + 900)));
}

export function isContenderIdentityHidden(
  blindMode: boolean,
  judgeStatus: JudgeStatus,
): boolean {
  return blindMode && judgeStatus !== "done";
}

export function getTurnSourceModels(
  isLive: boolean,
  liveModels: readonly string[],
  snapshot?: ArenaTurnSnapshot,
): string[] {
  if (!isLive && snapshot?.models.length) {
    return [...snapshot.models];
  }
  return [...liveModels];
}

export function buildStageSlots(
  models: readonly string[],
  judgeStatus: JudgeStatus,
  verdict: JudgeVerdict | null,
): StageDisplaySlot[] {
  const baseSlots = models.map((modelId, index) => {
    const ranking = verdict?.rankings.find((item) => item.modelId === modelId);
    return {
      modelId,
      slotIndex: index,
      blindLabel: `Candidate ${getSlotLetter(index)}`,
      rank: judgeStatus === "done" && ranking ? ranking.rank : null,
      ranking,
    };
  });

  if (judgeStatus !== "done" || !verdict?.rankings.length) {
    return baseSlots;
  }

  const rankOrder = new Map(
    verdict.rankings.map((item) => [item.modelId, item.rank] as const),
  );

  return [...baseSlots].sort((a, b) => {
    const rankA = rankOrder.get(a.modelId) ?? Number.MAX_SAFE_INTEGER;
    const rankB = rankOrder.get(b.modelId) ?? Number.MAX_SAFE_INTEGER;
    return rankA - rankB;
  });
}
