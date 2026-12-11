"use client";

import { memo } from "react";
import { Columns3, MessageSquare } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { setResponseMode, type ResponseMode } from "@/store/arenaConfigSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  selectIsAnyStreaming,
  selectIsImageMode,
  selectIsWebSearchMode,
} from "@/store/selectors";

interface ResponseModeToggleProps {
  variant?: "compact" | "segmented";
  imageMode?: boolean;
  className?: string;
}

const MODE_OPTIONS: readonly {
  id: ResponseMode;
  label: string;
  compactLabel: string;
  description: string;
  icon: typeof MessageSquare;
}[] = [
  {
    id: "single",
    label: "Single",
    compactLabel: "1",
    description: "Stream 1 model directly",
    icon: MessageSquare,
  },
  {
    id: "arena",
    label: "3 Models",
    compactLabel: "3",
    description: "Compare 3 models with Blind Judge",
    icon: Columns3,
  },
] as const;

export const ResponseModeToggle = memo(function ResponseModeToggle({
  variant = "compact",
  imageMode,
  className,
}: ResponseModeToggleProps) {
  const dispatch = useAppDispatch();
  const responseMode = useAppSelector(
    (state) => state.arenaConfig.responseMode,
  );
  const isCompact = variant === "compact";
  const storeIsImageMode = useAppSelector(selectIsImageMode);
  const storeIsWebSearchMode = useAppSelector(selectIsWebSearchMode);
  const isImageMode = imageMode ?? storeIsImageMode;
  const isLockedSingle = isImageMode || storeIsWebSearchMode;
  const isStreaming = useAppSelector(selectIsAnyStreaming);
  const effectiveMode = isLockedSingle ? "single" : responseMode;

  return (
    <div
      role="group"
      aria-label="Chat model count mode"
      className={cn(
        "inline-flex items-center rounded-full border border-gemini-border/80 bg-gemini-surface p-0.5",
        isCompact ? "h-8 gap-0.5" : "w-full gap-1 p-1",
        isStreaming && "opacity-60",
        className,
      )}
    >
      {MODE_OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = effectiveMode === option.id;
        const disabledByMode = isLockedSingle && option.id === "arena";
        const optionDisabled = isStreaming || disabledByMode;
        return (
          <Tooltip key={option.id}>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={optionDisabled}
                  aria-pressed={active}
                  onClick={() => {
                    if (!optionDisabled) {
                      dispatch(setResponseMode(option.id));
                    }
                  }}
                  className={cn(
                    "rounded-full disabled:cursor-not-allowed disabled:opacity-45",
                    isCompact ? "h-7 px-2.5 text-xs" : "flex-1 px-3 py-1.5 text-xs",
                    active
                      ? "bg-gemini-surface-active text-gemini-surface-active-fg shadow-xs hover:bg-gemini-surface-active"
                      : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  {isCompact ? (
                    <>
                      <span className="sm:hidden">{option.compactLabel}</span>
                      <span className="hidden sm:inline">{option.label}</span>
                    </>
                  ) : (
                    <span>{option.label}</span>
                  )}
                </Button>
              }
            />
            <TooltipContent>
              {disabledByMode
                ? isImageMode
                  ? "3-model comparison is disabled in Create images mode"
                  : "Web search summarizes live sources using openrouter/free"
                : option.description}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
});
