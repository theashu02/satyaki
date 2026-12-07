"use client";

import { Check, ChevronRight, HelpCircle } from "lucide-react";
import { Separator } from "@repo/ui/separator";
import { useAppDispatch } from "@/store/hooks";
import { setSettingsTab } from "@/store/workspaceUiSlice";
import type { GeminiSettingsTab } from "@/types/gemini";
import { ThemeSwitcher } from "./themeSwitcher";

interface SettingsPopoverBodyProps {
  compact?: boolean;
  onAfterSelect?: () => void;
}

export function SettingsPopoverBody({
  compact = false,
  onAfterSelect,
}: SettingsPopoverBodyProps) {
  const dispatch = useAppDispatch();

  const openTab = (tab: GeminiSettingsTab) => {
    onAfterSelect?.();
    dispatch(setSettingsTab(tab));
  };

  return (
    <>
      <ThemeSwitcher />
      <Separator className="my-1 bg-gemini-border/70" />
      {compact ? (
        <button
          type="button"
          onClick={() => openTab("instructions")}
          className="flex w-full items-center rounded-xl px-3 py-2 text-left text-[13px] text-gemini-text hover:bg-gemini-surface-hover"
        >
          Saved info &amp; shortcuts
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => openTab("instructions")}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-gemini-text hover:bg-gemini-surface-hover"
          >
            <span>Saved info</span>
            <ChevronRight className="size-4 text-gemini-text-subtle" />
          </button>
          <button
            type="button"
            onClick={() => openTab("apps")}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-gemini-text hover:bg-gemini-surface-hover"
          >
            <span>Connected apps</span>
            <Check className="size-4 text-gemini-accent" />
          </button>
          <button
            type="button"
            onClick={() => openTab("shortcuts")}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] text-gemini-text hover:bg-gemini-surface-hover"
          >
            <HelpCircle className="size-4 text-gemini-text-muted" />
            <span>Help &amp; shortcuts</span>
          </button>
        </>
      )}
    </>
  );
}
