"use client";

import { Trophy } from "lucide-react";
import { cn } from "@repo/ui/utils";
import { getSlotLetter, type SlotToneConfig } from "./arenaTypes";

export function ArenaRankBadge({
  rank,
  slotIndex,
  tone,
}: {
  rank: number | null;
  slotIndex: number;
  tone: SlotToneConfig;
}) {
  const isWinner = rank === 1;
  return (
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
      ) : rank !== null ? (
        `#${rank}`
      ) : (
        getSlotLetter(slotIndex)
      )}
    </span>
  );
}
