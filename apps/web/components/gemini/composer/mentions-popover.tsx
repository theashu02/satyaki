"use client";

import { useRef } from "react";
import { AtSign } from "lucide-react";
import { cn } from "@repo/ui/utils";
import { useDismissable } from "@/hooks/useDismissable";
import type { GeminiMentionOption } from "@/types/gemini";

interface MentionsPopoverProps {
  items: GeminiMentionOption[];
  placement: "up" | "down";
  onSelect: (item: GeminiMentionOption) => void;
  onDismiss: () => void;
}

export function MentionsPopover({
  items,
  placement,
  onSelect,
  onDismiss,
}: MentionsPopoverProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  useDismissable(containerRef, items.length > 0, onDismiss);

  if (items.length === 0) return null;

  return (
    <div
      ref={containerRef}
      role="listbox"
      aria-label="Connectors and skills"
      className={cn(
        "absolute left-4 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-2xl",
        placement === "up" ? "bottom-full mb-2" : "top-full mt-2",
      )}
    >
      <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--gemini-text-subtle)]">
        Connectors & skills
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="option"
          aria-selected={false}
          onClick={() => onSelect(item)}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--gemini-surface)] text-[var(--gemini-accent)]">
            <AtSign className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-[13.5px] font-medium text-[var(--gemini-text)]">
                {item.label}
              </span>
              <span className="text-[10.5px] text-[var(--gemini-text-subtle)]">
                {item.category}
              </span>
            </span>
            <span className="block truncate text-[11.5px] text-[var(--gemini-text-subtle)]">
              {item.description}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
