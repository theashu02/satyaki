"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Skeleton } from "@repo/ui/skeleton";
import { cn } from "@repo/ui/utils";
import { getArenaModelLabel } from "@/lib/arena/constants";
import { useAppSelector } from "@/store/hooks";
import { selectIsAnyStreaming, selectIsImageMode } from "@/store/selectors";

const ArenaControlsBody = dynamic(
  () =>
    import("./arenaControlsBody").then((mod) => mod.ArenaControlsBody),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3 py-1">
        <Skeleton className="h-9 w-full rounded-xl" />
        <Skeleton className="h-9 w-full rounded-xl" />
        <Skeleton className="h-9 w-full rounded-xl" />
      </div>
    ),
  },
);

export function ArenaControlsPopover() {
  const responseMode = useAppSelector(
    (state) => state.arenaConfig.responseMode,
  );
  const singleModelId = useAppSelector(
    (state) => state.arenaConfig.singleModelId,
  );
  const selectedModels = useAppSelector(
    (state) => state.arenaConfig.selectedModels,
  );
  const judgeModel = useAppSelector((state) => state.arenaConfig.judgeModel);
  const blindMode = useAppSelector((state) => state.arenaConfig.blindMode);
  const isImageMode = useAppSelector(selectIsImageMode);
  const isStreaming = useAppSelector(selectIsAnyStreaming);
  const [open, setOpen] = useState(false);

  const isSingle = isImageMode || responseMode === "single";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            aria-label="Chat mode and model configuration"
            className={cn(
              "h-9 max-w-48 gap-1.5 rounded-full border px-3 text-xs font-medium",
              !isSingle && blindMode
                ? "border-gemini-accent/40 bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active"
                : "border-gemini-border/80 bg-gemini-surface text-gemini-text hover:bg-gemini-surface-hover",
            )}
          >
            <SlidersHorizontal className="size-3.5 shrink-0" />
            <span className="hidden truncate sm:inline">
              {isImageMode
                ? "Single · FLUX.1"
                : isSingle
                  ? `Single · ${getArenaModelLabel(singleModelId)}`
                  : "3 Models"}
            </span>
            {!isSingle && blindMode ? (
              <Badge className="h-4 rounded-full bg-gemini-accent px-1.5 text-xs text-gemini-accent-fg">
                Blind
              </Badge>
            ) : null}
            <ChevronDown className="size-3.5 shrink-0 opacity-75" />
          </Button>
        }
      />

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-80 rounded-3xl border border-gemini-border bg-gemini-surface-elevated p-4 shadow-2xl ring-0"
      >
        {open ? (
          <ArenaControlsBody
            isImageMode={isImageMode}
            isSingle={isSingle}
            isStreaming={isStreaming}
            singleModelId={singleModelId}
            selectedModels={selectedModels}
            judgeModel={judgeModel}
            blindMode={blindMode}
            responseMode={responseMode}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
