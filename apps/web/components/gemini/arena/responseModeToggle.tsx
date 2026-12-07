"use client";

import { Columns3, MessageSquare } from "lucide-react";
import { setResponseMode, type ResponseMode } from "@/store/arenaConfigSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { cn } from "@repo/ui/utils";

interface ResponseModeToggleProps {
  variant?: "compact" | "segmented";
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

export function ResponseModeToggle({
  variant = "compact",
  className,
}: ResponseModeToggleProps) {
  const dispatch = useAppDispatch();
  const responseMode = useAppSelector(
    (state) => state.arenaConfig.responseMode,
  );
  const isStreaming = useAppSelector(
    (state) => state.arenaStream.isStreaming || state.composer.isStreaming,
  );

  const isCompact = variant === "compact";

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
        const active = responseMode === option.id;
        return (
          <button
            key={option.id}
            type="button"
            disabled={isStreaming}
            aria-pressed={active}
            title={option.description}
            onClick={() => dispatch(setResponseMode(option.id))}
            className={cn(
              "inline-flex items-center justify-center gap-1 rounded-full font-medium transition-colors disabled:cursor-not-allowed",
              isCompact ? "h-7 px-2.5 text-xs" : "flex-1 px-3 py-1.5 text-xs",
              active
                ? "bg-gemini-surface-active text-gemini-surface-active-fg shadow-xs"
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
          </button>
        );
      })}
    </div>
  );
}
