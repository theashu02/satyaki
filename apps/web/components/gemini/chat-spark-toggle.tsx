"use client";

import { cn } from "@repo/ui/utils";
import type { GeminiComposerMode } from "@/types/gemini";

interface ChatSparkToggleProps {
  mode: GeminiComposerMode;
  onChange: (mode: GeminiComposerMode) => void;
}

export function ChatSparkToggle({ mode, onChange }: ChatSparkToggleProps) {
  const activeIndex = mode === "chat" ? 0 : 1;

  return (
    <div
      role="group"
      aria-label="Workspace mode"
      className="inline-flex items-center rounded-full border border-[var(--gemini-border)]/80 bg-[var(--gemini-surface)]/80 p-1 backdrop-blur-sm"
    >
      <div className="relative grid grid-cols-2 items-center">
        {/* Sliding active pill indicator */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-full bg-[var(--gemini-surface-elevated)] shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)]"
          style={{
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />

        {(
          [
            { id: "chat", label: "Chat" },
            { id: "task", label: "Task" },
          ] as const
        ).map((item) => {
          const isSelected = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChange(item.id)}
              className={cn(
                "relative z-10 min-w-[76px] rounded-full px-4 py-1.5 text-center text-[13.5px] font-medium transition-colors",
                isSelected
                  ? "text-[var(--gemini-text)]"
                  : "text-[var(--gemini-text-muted)] hover:text-[var(--gemini-text)]",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
