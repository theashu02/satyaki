"use client";

import { memo, useState, type ReactNode } from "react";
import { BookOpen, Globe, Plug } from "lucide-react";
import { cn } from "@repo/ui/utils";
import type {
  LiveAssistantStatus,
  LiveAssistantStatusPhase,
} from "@/lib/gemini/liveStatus";
import { CadencedShimmerText } from "./cadencedShimmerText";

function renderPhaseIcon(phase: LiveAssistantStatusPhase): ReactNode {
  switch (phase) {
    case "searching":
      return <Globe className="size-3.5 shrink-0 text-gemini-text-subtle" />;
    case "reading":
      return <BookOpen className="size-3.5 shrink-0 text-gemini-text-subtle" />;
    case "tool":
      return <Plug className="size-3.5 shrink-0 text-gemini-text-subtle" />;
    case "thinking":
      return null;
  }
}

interface StatusTransitionState {
  displayed: LiveAssistantStatus;
  outgoing: LiveAssistantStatus | null;
  version: number;
  revealIncoming: boolean;
}

interface LiveStatusIndicatorProps {
  status: LiveAssistantStatus;
  className?: string;
}

/**
 * Real-time ChatGPT-style assistant status line ("Thinking..." -> "Searching..."
 * -> "Reading N sources...") with zero-shift grid-slot handoff transitions and
 * inline progress text.
 */
export const LiveStatusIndicator = memo(function LiveStatusIndicator({
  status,
  className,
}: LiveStatusIndicatorProps) {
  const [transition, setTransition] = useState<StatusTransitionState>(() => ({
    displayed: status,
    outgoing: null,
    version: 0,
    revealIncoming: false,
  }));

  if (transition.displayed.key !== status.key) {
    setTransition({
      displayed: status,
      outgoing: transition.displayed,
      version: transition.version + 1,
      revealIncoming: true,
    });
  } else if (
    transition.displayed.label !== status.label ||
    transition.displayed.detail !== status.detail
  ) {
    setTransition({
      ...transition,
      displayed: status,
    });
  }

  const activeStatus = transition.displayed;
  const icon = renderPhaseIcon(activeStatus.phase);
  const hasHandoff = transition.outgoing !== null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-live-status={activeStatus.phase}
      className={cn(
        "flex min-w-0 max-w-full items-center gap-2 py-1.5 text-[14px] leading-6 select-none",
        className,
      )}
    >
      {icon ? (
        <span
          key={activeStatus.phase}
          className="satyaki-status-receive inline-flex shrink-0 items-center"
        >
          {icon}
        </span>
      ) : null}

      <span className="satyaki-status-slot min-w-0 flex-1">
        {transition.outgoing ? (
          <span
            key={`out-${transition.version - 1}`}
            aria-hidden="true"
            className="satyaki-status-outgoing inline-flex min-w-0 items-baseline gap-1.5 text-gemini-text-subtle/75"
            onAnimationEnd={() =>
              setTransition((prev) =>
                prev.outgoing ? { ...prev, outgoing: null } : prev,
              )
            }
          >
            <span className="shrink-0 font-normal">
              {transition.outgoing.label}
            </span>
            {transition.outgoing.detail ? (
              <span className="min-w-0 truncate text-[13px] text-gemini-text-subtle/60">
                {transition.outgoing.detail}
              </span>
            ) : null}
          </span>
        ) : null}

        <span
          key={`in-${transition.version}`}
          onAnimationEnd={(event) => {
            if (
              event.target === event.currentTarget &&
              transition.revealIncoming
            ) {
              setTransition((prev) =>
                prev.revealIncoming ? { ...prev, revealIncoming: false } : prev,
              );
            }
          }}
          className={cn(
            "satyaki-status-viewport min-w-0",
            transition.revealIncoming
              ? "satyaki-status-reveal"
              : "satyaki-status-receive",
          )}
        >
          <span className="satyaki-status-label inline-flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
            <CadencedShimmerText
              startWithSweep={hasHandoff || transition.version > 0}
              className="shrink-0 font-normal"
            >
              {activeStatus.label}
            </CadencedShimmerText>

            {activeStatus.detail ? (
              <span className="min-w-0 truncate text-[13px] font-normal text-gemini-text-subtle/75">
                {activeStatus.detail}
              </span>
            ) : null}
          </span>
        </span>
      </span>
    </div>
  );
});
