"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  BookMarked,
  Clock,
  Code2,
  Compass,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import type {
  GeminiCanvasArtifact,
  GeminiConversation,
  GeminiGem,
  GeminiSettings,
  GeminiViewMode,
} from "@/types/gemini";

function renderGemIcon(icon: GeminiGem["icon"]): ReactNode {
  switch (icon) {
    case "code":
      return <Code2 className="size-5" />;
    case "pen":
      return <Pencil className="size-5" />;
    case "graduation":
      return <GraduationCap className="size-5" />;
    case "compass":
      return <Compass className="size-5" />;
    case "sparkles":
      return <Sparkles className="size-5" />;
  }
}

export function LibraryView({
  mode,
  conversations,
  onOpenArtifact,
  onOpenConversation,
  onStartPrompt,
}: {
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
}) {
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

  const meta = {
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
  }[mode];

  const HeaderIcon = meta.Icon;

  return (
    <div className="gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-[920px] space-y-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-[var(--gemini-surface)] text-[var(--gemini-accent)]">
            <HeaderIcon className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-normal text-[var(--gemini-text)]">
              {meta.title}
            </h1>
            <p className="text-sm text-[var(--gemini-text-muted)]">
              {meta.subtitle}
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
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gemini-surface-active)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--gemini-surface-active-fg)]">
                      <Clock className="size-3" />
                      Active Task
                    </span>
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
            {(mode === "students"
              ? [
                  "Create an interactive flashcard study guide for distributed systems",
                  "Walk me through dynamic programming step by step",
                  "Quiz me on TypeScript generics and conditional types",
                ]
              : [
                  "Start a notebook comparing React Server Components vs Islands",
                  "Synthesize architecture notes for an SSE streaming gateway",
                  "Organize research sources for edge caching strategies",
                ]
            ).map((starter) => (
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
            ))}
          </div>
        ) : (
          (() => {
            const filtered =
              mode === "images"
                ? items.filter((item) => Boolean(item.visualTitle))
                : items;

            if (filtered.length === 0) {
              return (
                <div className="rounded-3xl border border-dashed border-[var(--gemini-border)] p-10 text-center">
                  <p className="text-sm text-[var(--gemini-text-muted)]">
                    Create something using Canvas or Create images to see it collected here.
                  </p>
                </div>
              );
            }

            return (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((item, idx) =>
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
                          <span className="rounded-full bg-[var(--gemini-surface-elevated)] px-2.5 py-0.5 text-[11px] uppercase text-[var(--gemini-text-subtle)]">
                            {item.artifact.language}
                          </span>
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
            );
          })()
        )}
      </div>
    </div>
  );
}

export function GemsView({
  gems,
  onSelectGem,
  onCreateGem,
}: {
  gems: GeminiGem[];
  onSelectGem: (gemId: string) => void;
  onCreateGem: (gem: Omit<GeminiGem, "id">) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instruction, setInstruction] = useState("");

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    onCreateGem({
      name: name.trim(),
      description:
        description.trim() || "Custom Gem tailored to your workflow.",
      instruction:
        instruction.trim() || "Respond concisely with practical structure.",
      accentColor: "#4285f4",
      icon: "sparkles",
      isCustom: true,
    });
    setName("");
    setDescription("");
    setInstruction("");
    setCreating(false);
  };

  return (
    <div className="gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-[920px] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-normal text-[var(--gemini-text)]">
              Gem manager
            </h1>
            <p className="text-sm text-[var(--gemini-text-muted)]">
              Customize versions of Gemini with specialized instructions for repeat tasks
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreating((prev) => !prev)}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--gemini-accent)] px-5 text-sm font-medium text-[var(--gemini-accent-fg)] transition-opacity hover:opacity-90"
          >
            <Plus className="size-4" />
            <span>New Gem</span>
          </button>
        </div>

        {creating ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)] p-5"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--gemini-text-muted)]">
                  Gem name
                </label>
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g., API Architect"
                  className="h-10 w-full rounded-xl border border-[var(--gemini-border)] bg-[var(--gemini-bg)] px-3 text-sm text-[var(--gemini-text)] outline-none focus:border-[var(--gemini-accent)]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--gemini-text-muted)]">
                  Short description
                </label>
                <input
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What this Gem helps you accomplish"
                  className="h-10 w-full rounded-xl border border-[var(--gemini-border)] bg-[var(--gemini-bg)] px-3 text-sm text-[var(--gemini-text)] outline-none focus:border-[var(--gemini-accent)]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--gemini-text-muted)]">
                Instructions
              </label>
              <textarea
                rows={3}
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                placeholder="Describe tone, format, constraints, or expertise..."
                className="w-full rounded-xl border border-[var(--gemini-border)] bg-[var(--gemini-bg)] p-3 text-sm text-[var(--gemini-text)] outline-none focus:border-[var(--gemini-accent)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="rounded-full px-4 py-2 text-sm text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[var(--gemini-accent)] px-5 py-2 text-sm font-medium text-[var(--gemini-accent-fg)]"
              >
                Save Gem
              </button>
            </div>
          </form>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gems.map((gem) => (
            <button
              key={gem.id}
              type="button"
              onClick={() => onSelectGem(gem.id)}
              className="flex flex-col justify-between rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/70 p-5 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
            >
              <div>
                <span
                  className="mb-4 flex size-10 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: gem.accentColor }}
                >
                  {renderGemIcon(gem.icon)}
                </span>
                <h2 className="text-base font-medium text-[var(--gemini-text)]">
                  {gem.name}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--gemini-text-muted)]">
                  {gem.description}
                </p>
              </div>
              <span className="mt-4 text-xs font-medium text-[var(--gemini-accent)]">
                Start chat →
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SearchChatsModal({
  isOpen,
  conversations,
  onSelectConversation,
  onClose,
}: {
  isOpen: boolean;
  conversations: GeminiConversation[];
  onSelectConversation: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  if (!isOpen) return null;

  const q = query.trim().toLowerCase();
  const matches = conversations
    .filter((conv) => !conv.isTemporary)
    .filter((conv) => {
      if (!q) return true;
      if (conv.title.toLowerCase().includes(q)) return true;
      return conv.messages.some((m) => m.content.toLowerCase().includes(q));
    });

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-16 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--gemini-border)] px-4 py-3">
          <Search className="size-5 text-[var(--gemini-text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") onClose();
            }}
            placeholder="Search chats"
            className="flex-1 bg-transparent text-[15px] text-[var(--gemini-text)] placeholder:text-[var(--gemini-text-subtle)] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-full p-1.5 text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="gemini-scrollbar max-h-80 overflow-y-auto p-2">
          {matches.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--gemini-text-subtle)]">
              No matching conversations found.
            </p>
          ) : (
            <ul className="space-y-1">
              {matches.map((conv) => (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--gemini-surface-hover)]"
                  >
                    <span className="truncate text-sm font-medium text-[var(--gemini-text)]">
                      {conv.title}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--gemini-text-subtle)]">
                      {conv.messages.length} msgs
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  activeTab,
  settings,
  onChangeTab,
  onSaveInstructions,
  onToggleApp,
  onClearHistory,
  onClose,
}: {
  activeTab: "instructions" | "apps" | "shortcuts" | null;
  settings: GeminiSettings;
  onChangeTab: (tab: "instructions" | "apps" | "shortcuts") => void;
  onSaveInstructions: (text: string) => void;
  onToggleApp: (appId: string) => void;
  onClearHistory: () => void;
  onClose: () => void;
}) {
  const [draftInstructions, setDraftInstructions] = useState(
    settings.customInstructions,
  );

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (!activeTab) return null;

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--gemini-border)] px-5 py-4">
          <h2 className="text-lg font-medium text-[var(--gemini-text)]">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-full p-1.5 text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-[var(--gemini-border)] px-5 py-2">
          {(
            [
              { id: "instructions", label: "Saved info" },
              { id: "apps", label: "Connected apps" },
              { id: "shortcuts", label: "Shortcuts" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                activeTab === tab.id
                  ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)]"
                  : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)]",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeTab === "instructions" ? (
            <div className="space-y-4">
              <p className="text-sm text-[var(--gemini-text-muted)]">
                Share preferences or context you want Gemini to remember across chats.
              </p>
              <textarea
                rows={4}
                value={draftInstructions}
                onChange={(event) => setDraftInstructions(event.target.value)}
                placeholder="e.g., Prefer concise TypeScript examples with modular components."
                className="w-full rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-bg)] p-3 text-sm text-[var(--gemini-text)] outline-none focus:border-[var(--gemini-accent)]"
              />
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--destructive)] hover:bg-[var(--gemini-surface-hover)]"
                >
                  <Trash2 className="size-3.5" />
                  <span>Clear all chats</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveInstructions(draftInstructions);
                    onClose();
                  }}
                  className="rounded-full bg-[var(--gemini-accent)] px-5 py-2 text-sm font-medium text-[var(--gemini-accent-fg)]"
                >
                  Save
                </button>
              </div>
            </div>
          ) : null}

          {activeTab === "apps" ? (
            <div className="space-y-3">
              {settings.connectedApps.map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface)]/60 p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--gemini-text)]">
                      {app.name}
                    </p>
                    <p className="text-xs text-[var(--gemini-text-muted)]">
                      {app.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={app.enabled}
                    onClick={() => onToggleApp(app.id)}
                    className={cn(
                      "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                      app.enabled
                        ? "bg-[var(--gemini-accent)]"
                        : "bg-[var(--gemini-border)]",
                    )}
                  >
                    <span
                      className={cn(
                        "block size-5 translate-y-0.5 rounded-full bg-white shadow transition-transform",
                        app.enabled ? "translate-x-5.5" : "translate-x-0.5",
                      )}
                    />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {activeTab === "shortcuts" ? (
            <div className="space-y-2.5 text-sm">
              {[
                { keys: "Ctrl / Cmd + K", action: "Search chats" },
                { keys: "Ctrl / Cmd + Shift + O", action: "Start new chat" },
                { keys: "Ctrl / Cmd + Shift + M", action: "Cycle model" },
                { keys: "Enter", action: "Send prompt" },
                { keys: "Shift + Enter", action: "Insert new line" },
                { keys: "Escape", action: "Close open menus or panels" },
              ].map((row) => (
                <div
                  key={row.keys}
                  className="flex items-center justify-between rounded-2xl bg-[var(--gemini-surface)] px-4 py-2.5"
                >
                  <span className="text-[var(--gemini-text)]">{row.action}</span>
                  <kbd className="rounded-lg border border-[var(--gemini-border)] bg-[var(--gemini-bg)] px-2 py-0.5 font-mono text-xs text-[var(--gemini-text-muted)]">
                    {row.keys}
                  </kbd>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
