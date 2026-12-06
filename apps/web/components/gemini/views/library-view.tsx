"use client";

import {
  BookMarked,
  Clock,
  Code2,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import type {
  GeminiCanvasArtifact,
  GeminiConversation,
  GeminiViewMode,
} from "@/types/gemini";

interface LibraryViewProps {
  mode: Extract<
    GeminiViewMode,
    "library" | "images" | "scheduled" | "students" | "notebooks"
  >;
  conversations: GeminiConversation[];
  onOpenArtifact: (
    conversationId: string,
    artifact: GeminiCanvasArtifact,
  ) => void;
  onOpenConversation: (conversationId: string) => void;
  onStartPrompt: (prompt: string) => void;
}

const VIEW_METADATA = {
  library: {
    title: "Library",
    subtitle: "Canvas documents, code prototypes, and generated visuals",
    Icon: LayoutGrid,
  },
  images: {
    title: "Images",
    subtitle: "Visual concepts and artwork generated with Imagen",
    Icon: ImagePlus,
  },
  scheduled: {
    title: "Scheduled",
    subtitle: "Automated tasks and recurring workflow digests",
    Icon: Clock,
  },
  students: {
    title: "Students",
    subtitle: "Guided Learning sessions, study guides, and exam prep",
    Icon: GraduationCap,
  },
  notebooks: {
    title: "Notebooks",
    subtitle: "Structured research notebooks and multi-source notes",
    Icon: BookMarked,
  },
} as const;

const STUDENT_STARTERS = [
  "Create an interactive flashcard study guide for distributed systems",
  "Walk me through dynamic programming step by step",
  "Quiz me on TypeScript generics and conditional types",
] as const;

const NOTEBOOK_STARTERS = [
  "Start a notebook comparing React Server Components vs Islands",
  "Synthesize architecture notes for an SSE streaming gateway",
  "Organize research sources for edge caching strategies",
] as const;

export function LibraryView({
  mode,
  conversations,
  onOpenArtifact,
  onOpenConversation,
  onStartPrompt,
}: LibraryViewProps) {
  const items: Array<{
    conversationId: string;
    conversationTitle: string;
    artifact?: GeminiCanvasArtifact;
    visualTitle?: string;
    visualPrompt?: string;
    palette?: [string, string, string];
  }> = [];

  for (const conv of conversations) {
    for (const msg of conv.messages) {
      if (msg.canvasArtifact) {
        items.push({
          conversationId: conv.id,
          conversationTitle: conv.title,
          artifact: msg.canvasArtifact,
        });
      }
      if (msg.generatedVisual) {
        items.push({
          conversationId: conv.id,
          conversationTitle: conv.title,
          visualTitle: msg.generatedVisual.title,
          visualPrompt: msg.generatedVisual.prompt,
          palette: msg.generatedVisual.palette,
        });
      }
    }
  }

  const scheduledConvs = conversations.filter((c) => c.isTask);
  const { title, subtitle, Icon: HeaderIcon } = VIEW_METADATA[mode];
  const filteredItems =
    mode === "images" ? items.filter((item) => Boolean(item.visualTitle)) : items;

  return (
    <div className="gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-[920px] space-y-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-[var(--gemini-surface)] text-[var(--gemini-accent)]">
            <HeaderIcon className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-normal text-[var(--gemini-text)]">
              {title}
            </h1>
            <p className="text-sm text-[var(--gemini-text-muted)]">
              {subtitle}
            </p>
          </div>
        </div>

        {mode === "scheduled" ? (
          scheduledConvs.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[var(--gemini-border)] p-10 text-center">
              <p className="text-sm text-[var(--gemini-text-muted)]">
                Switch to the <strong>Task</strong> toggle below the prompt bar to create a scheduled workflow.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {scheduledConvs.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onOpenConversation(conv.id)}
                  className="flex flex-col justify-between rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/70 p-5 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
                >
                  <div>
                    <Badge className="bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]">
                      <Clock className="size-3" />
                      Active Task
                    </Badge>
                    <h2 className="mt-3 text-base font-medium text-[var(--gemini-text)]">
                      {conv.title}
                    </h2>
                  </div>
                  <span className="mt-4 text-xs font-medium text-[var(--gemini-accent)]">
                    View task details →
                  </span>
                </button>
              ))}
            </div>
          )
        ) : mode === "students" || mode === "notebooks" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(mode === "students" ? STUDENT_STARTERS : NOTEBOOK_STARTERS).map(
              (starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => onStartPrompt(starter)}
                  className="flex flex-col justify-between rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/70 p-5 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
                >
                  <p className="text-sm leading-relaxed text-[var(--gemini-text)]">
                    {starter}
                  </p>
                  <span className="mt-4 text-xs font-medium text-[var(--gemini-accent)]">
                    Launch session →
                  </span>
                </button>
              ),
            )}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--gemini-border)] p-10 text-center">
            <p className="text-sm text-[var(--gemini-text-muted)]">
              Create something using Canvas or Create images to see it collected here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item, idx) =>
              item.artifact ? (
                <button
                  key={`${item.artifact.id}-${idx}`}
                  type="button"
                  onClick={() =>
                    onOpenArtifact(item.conversationId, item.artifact!)
                  }
                  className="flex flex-col justify-between rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/70 p-5 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--gemini-surface-elevated)] text-[var(--gemini-accent)]">
                        <Code2 className="size-4" />
                      </span>
                      <Badge
                        variant="secondary"
                        className="bg-[var(--gemini-surface-elevated)] uppercase text-[var(--gemini-text-subtle)]"
                      >
                        {item.artifact.language}
                      </Badge>
                    </div>
                    <h2 className="line-clamp-1 text-base font-medium text-[var(--gemini-text)]">
                      {item.artifact.title}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--gemini-text-muted)]">
                      From: {item.conversationTitle}
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-medium text-[var(--gemini-accent)]">
                    Open in Canvas →
                  </span>
                </button>
              ) : (
                <button
                  key={`visual-${idx}`}
                  type="button"
                  onClick={() => onOpenConversation(item.conversationId)}
                  className="overflow-hidden rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/70 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
                >
                  <div
                    className="h-28 w-full"
                    style={{
                      background: `linear-gradient(135deg, ${item.palette?.[0] ?? "#4285f4"}, ${item.palette?.[1] ?? "#9b72cb"}, ${item.palette?.[2] ?? "#d96570"})`,
                    }}
                  />
                  <div className="p-4">
                    <h2 className="line-clamp-1 text-sm font-medium text-[var(--gemini-text)]">
                      {item.visualTitle}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--gemini-text-muted)]">
                      {item.visualPrompt}
                    </p>
                  </div>
                </button>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
