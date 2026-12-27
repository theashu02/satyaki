"use client";

import { useId } from "react";
import { cn } from "@repo/ui/utils";
import { GEMINI_ICONS_STYLES } from "@/css/workspace.styles";

interface GeminiSparkleIconProps {
  className?: string;
  variant?: "gradient" | "blue" | "mono";
  isStreaming?: boolean;
}

export function GeminiSparkleIcon({
  className,
  variant = "gradient",
  isStreaming = false,
}: GeminiSparkleIconProps) {
  const gradientId = useId();
  const fill =
    variant === "gradient"
      ? `url(#${gradientId})`
      : variant === "blue"
        ? "var(--gemini-brand-blue)"
        : "currentColor";

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn(
        GEMINI_ICONS_STYLES.base,
        isStreaming && GEMINI_ICONS_STYLES.streaming,
        className,
      )}
    >
      {variant === "gradient" ? (
        <defs>
          <linearGradient
            id={gradientId}
            x1="2"
            y1="2"
            x2="22"
            y2="22"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="var(--gemini-brand-cyan)" />
            <stop offset="45%" stopColor="var(--gemini-brand-blue)" />
            <stop offset="75%" stopColor="var(--gemini-brand-purple)" />
            <stop offset="100%" stopColor="var(--gemini-brand-rose)" />
          </linearGradient>
        </defs>
      ) : null}
      <path
        d="M12 1.5C12.48 7.22 16.78 11.52 22.5 12C16.78 12.48 12.48 16.78 12 22.5C11.52 16.78 7.22 12.48 1.5 12C7.22 11.52 11.52 7.22 12 1.5Z"
        fill={fill}
      />
    </svg>
  );
}

export function GemIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn(GEMINI_ICONS_STYLES.base, className)}
    >
      <path d="M6 3h12l4 6-10 12L2 9z" />
      <path d="M11 3 8 9l4 12 4-12-3-6" />
      <path d="M2 9h20" />
    </svg>
  );
}
