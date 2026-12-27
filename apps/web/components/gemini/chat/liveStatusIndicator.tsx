"use client";

import { memo, useState, type ReactNode } from "react";
import { BookOpen, Globe, Plug } from "lucide-react";
import { cn } from "@repo/ui/utils";
import type {
  LiveAssistantStatus,
  LiveAssistantStatusPhase,
} from "@/lib/gemini/liveStatus";
import { LIVE_STATUS_STYLES as s } from "@/css/chat.styles";
import { CadencedShimmerText } from "./cadencedShimmerText";

function renderPhaseIcon(phase: LiveAssistantStatusPhase): ReactNode {
  switch (phase) {
    case "searching":
      return <Globe className={s.phaseIcon} />;
    case "reading":
      return <BookOpen className={s.phaseIcon} />;
    case "tool":
      return <Plug className={s.phaseIcon} />;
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
      className={cn(s.root, className)}
    >
      {icon ? (
        <span key={activeStatus.phase} className={s.iconWrap}>
          {icon}
        </span>
      ) : null}

      <span className={s.slot}>
        {transition.outgoing ? (
          <span
            key={`out-${transition.version - 1}`}
            aria-hidden="true"
            className={s.outgoing}
            onAnimationEnd={() =>
              setTransition((prev) =>
                prev.outgoing ? { ...prev, outgoing: null } : prev,
              )
            }
          >
            <span className={s.outgoingLabel}>{transition.outgoing.label}</span>
            {transition.outgoing.detail ? (
              <span className={s.outgoingDetail}>{transition.outgoing.detail}</span>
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
            s.viewportBase,
            transition.revealIncoming ? s.viewportReveal : s.viewportReceive,
          )}
        >
          <span className={s.labelRow}>
            <CadencedShimmerText
              startWithSweep={hasHandoff || transition.version > 0}
              className={s.shimmerLabel}
            >
              {activeStatus.label}
            </CadencedShimmerText>

            {activeStatus.detail ? (
              <span className={s.detail}>{activeStatus.detail}</span>
            ) : null}
          </span>
        </span>
      </span>
    </div>
  );
});
