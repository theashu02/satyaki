"use client";

import { Check, ChevronRight, HelpCircle } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Separator } from "@repo/ui/separator";
import type { GeminiSettingsTab } from "@/common/types";
import { useAppDispatch } from "@/store/hooks";
import { setSettingsTab } from "@/store/slices/workspaceUiSlice";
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
        <Button
          type="button"
          variant="ghost"
          onClick={() => openTab("instructions")}
          className="h-auto w-full justify-start rounded-xl px-3 py-2 text-left text-[13px] font-normal text-gemini-text hover:bg-gemini-surface-hover"
        >
          Saved info &amp; shortcuts
        </Button>
      ) : (
        <>
          <Button
            type="button"
            variant="ghost"
            onClick={() => openTab("instructions")}
            className="h-auto w-full justify-between rounded-xl px-3 py-2 text-left text-[13px] font-normal text-gemini-text hover:bg-gemini-surface-hover"
          >
            <span>Saved info</span>
            <ChevronRight className="size-4 text-gemini-text-subtle" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => openTab("apps")}
            className="h-auto w-full justify-between rounded-xl px-3 py-2 text-left text-[13px] font-normal text-gemini-text hover:bg-gemini-surface-hover"
          >
            <span>Connected apps</span>
            <Check className="size-4 text-gemini-accent" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => openTab("shortcuts")}
            className="h-auto w-full justify-start gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-normal text-gemini-text hover:bg-gemini-surface-hover"
          >
            <HelpCircle className="size-4 text-gemini-text-muted" />
            <span>Help &amp; shortcuts</span>
          </Button>
        </>
      )}
    </>
  );
}
