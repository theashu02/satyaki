"use client";

import { useCallback } from "react";
import { useTransientFlag } from "./useTransientState";

/**
 * Shared clipboard write hook with automatic copied indicator reset and unmount timer cleanup.
 */
export function useClipboardCopy(durationMs = 1800) {
  const { active: copied, trigger } = useTransientFlag(durationMs);

  const copyText = useCallback(
    async (text: string): Promise<boolean> => {
      if (typeof navigator === "undefined" || !navigator.clipboard) {
        return false;
      }
      try {
        await navigator.clipboard.writeText(text);
        trigger();
        return true;
      } catch {
        return false;
      }
    },
    [trigger],
  );

  return { copied, copyText };
}
