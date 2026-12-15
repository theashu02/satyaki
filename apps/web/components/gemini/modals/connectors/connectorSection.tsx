"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";

interface ConnectorSectionProps {
  title: string;
  isFocused?: boolean;
  onToggleFocus: () => void;
  children: ReactNode;
}

export function ConnectorSection({
  title,
  isFocused = false,
  onToggleFocus,
  children,
}: ConnectorSectionProps) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onToggleFocus}
          className="h-auto gap-1 rounded-md px-0 py-0 text-sm font-medium text-gemini-text transition-colors hover:bg-transparent hover:text-gemini-accent dark:hover:bg-transparent motion-reduce:transition-none"
        >
          {isFocused ? (
            <ChevronLeft
              aria-hidden="true"
              className="size-4 text-gemini-text-muted"
            />
          ) : null}
          <span>{title}</span>
          {!isFocused ? (
            <ChevronRight
              aria-hidden="true"
              className="size-4 text-gemini-text-muted transition-transform duration-150 group-hover/button:translate-x-0.5 motion-reduce:transition-none"
            />
          ) : null}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

const SKELETON_SECTIONS = [0, 1] as const;
const SKELETON_ITEMS = [0, 1, 2, 3] as const;

export function ConnectorDirectorySkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading apps">
      {SKELETON_SECTIONS.map((sectionIdx) => (
        <div key={sectionIdx} className="space-y-3">
          <Skeleton className="ml-2 h-4 w-36 rounded-md bg-gemini-surface" />
          <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            {SKELETON_ITEMS.map((itemIdx) => (
              <div key={itemIdx} className="flex items-center gap-3 px-2 py-2">
                <Skeleton className="size-10 shrink-0 rounded-xl bg-gemini-surface" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-24 rounded bg-gemini-surface" />
                  <Skeleton className="h-3 w-40 rounded bg-gemini-surface/70" />
                </div>
                <Skeleton className="size-4 shrink-0 rounded bg-gemini-surface" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
