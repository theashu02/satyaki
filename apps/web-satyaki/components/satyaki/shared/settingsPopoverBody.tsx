"use client";

import { Check, ChevronRight, HelpCircle } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Separator } from "@repo/ui/separator";
import { SETTINGS_POPOVER_BODY_STYLES } from "@/css/shared.styles";
import { useWorkspaceStore, type SatyakiSettingsTab } from "@/store/useWorkspaceStore";
import { ThemeSwitcher } from "./themeSwitcher";

interface SettingsPopoverBodyProps {
  compact?: boolean;
  onAfterSelect?: () => void;
}

export function SettingsPopoverBody({ compact = false, onAfterSelect }: SettingsPopoverBodyProps) {
  const setSettingsTab = useWorkspaceStore((state) => state.setSettingsTab);

  const openTab = (tab: SatyakiSettingsTab) => {
    onAfterSelect?.();
    setSettingsTab(tab);
  };

  return (
    <>
      <ThemeSwitcher />
      <Separator className={SETTINGS_POPOVER_BODY_STYLES.separator} />
      {compact ? (
        <Button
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
            onClick={() => openTab("apps")}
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
