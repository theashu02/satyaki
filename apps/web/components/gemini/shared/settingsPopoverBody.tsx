"use client";

import { Check, ChevronRight, HelpCircle } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Separator } from "@repo/ui/separator";
import type { GeminiSettingsTab } from "@/common";
import { SETTINGS_POPOVER_BODY_STYLES } from "@/css/shared.styles";
import { setSettingsTab } from "@/store";
import { useAppDispatch } from "@/store/hooks";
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
      <Separator className={SETTINGS_POPOVER_BODY_STYLES.separator} />
      {compact ? (
        <Button
          type="button"
          variant="ghost"
          onClick={() => openTab("instructions")}
          className={SETTINGS_POPOVER_BODY_STYLES.itemStart}
        >
          Saved info &amp; shortcuts
        </Button>
      ) : (
        <>
          <Button
            variant="ghost"
            onClick={() => openTab("instructions")}
            className={SETTINGS_POPOVER_BODY_STYLES.itemBetween}
          >
            <span>Saved info</span>
            <ChevronRight className={SETTINGS_POPOVER_BODY_STYLES.chevronIcon} />
          </Button>
          <Button
            variant="ghost"
            onClick={() => {}}
            className={SETTINGS_POPOVER_BODY_STYLES.itemBetween}
          >
            <span>Connected apps</span>
            <Check className={SETTINGS_POPOVER_BODY_STYLES.checkIcon} />
          </Button>
          <Button
            variant="ghost"
            onClick={() => openTab("shortcuts")}
            className={SETTINGS_POPOVER_BODY_STYLES.itemStartGap}
          >
            <HelpCircle className={SETTINGS_POPOVER_BODY_STYLES.helpIcon} />
            <span>Help &amp; shortcuts</span>
          </Button>
        </>
      )}
    </>
  );
}
