"use client";

import { memo } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import { MODEL_PICKER_STYLES as s } from "@/css/shared.styles";
import { CHAT_MODEL_OPTIONS, getChatModelLabel } from "@/lib/models";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";

interface ModelPickerMenuProps {
  menuPlacement?: "up" | "down";
  className?: string;
}

export const ModelPickerMenu = memo(function ModelPickerMenu({
  menuPlacement = "down",
  className,
}: ModelPickerMenuProps) {
  const chatModelId = useWorkspaceStore((state) => state.chatModelId);
  const setChatModelId = useWorkspaceStore((state) => state.setChatModelId);
  const triggerLabel = getChatModelLabel(chatModelId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" className={cn(s.trigger, className)}>
            <span className={s.dot} />
            <span className={s.label}>{triggerLabel}</span>
            <ChevronDown className={s.chevron} />
          </Button>
        }
      />

      <DropdownMenuContent
        side={menuPlacement === "up" ? "top" : "bottom"}
        align="end"
        sideOffset={8}
        className={s.menuSurface}
      >
        {CHAT_MODEL_OPTIONS.map((model) => {
          const selected = chatModelId === model.id;
          return (
            <DropdownMenuItem
              key={model.id}
              onClick={() => setChatModelId(model.id)}
              className={s.item}
            >
              <span className={s.iconWrap}>
                {selected ? <Check className={s.checkLead} strokeWidth={1.75} /> : null}
              </span>
              <span className={s.textWrap}>
                <span className={s.itemLabel}>{model.label}</span>
                <span className={s.itemMeta}>{model.provider}</span>
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
