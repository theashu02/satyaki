"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  Code2,
  Compass,
  GraduationCap,
  Pencil,
  Plus,
  Sparkles,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { Textarea } from "@repo/ui/textarea";
import type { GeminiGem } from "@/types/gemini";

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

  const handleSubmit = (event: FormEvent) => {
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
          <Button
            type="button"
            onClick={() => setCreating((prev) => !prev)}
            className="h-10 rounded-full bg-[var(--gemini-accent)] px-5 text-[var(--gemini-accent-fg)] hover:bg-[var(--gemini-accent)]/90"
          >
            <Plus className="size-4" />
            <span>New Gem</span>
          </Button>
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
                <Input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g., API Architect"
                  className="h-10 rounded-xl border-[var(--gemini-border)] bg-[var(--gemini-bg)]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--gemini-text-muted)]">
                  Short description
                </label>
                <Input
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What this Gem helps you accomplish"
                  className="h-10 rounded-xl border-[var(--gemini-border)] bg-[var(--gemini-bg)]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--gemini-text-muted)]">
                Instructions
              </label>
              <Textarea
                rows={3}
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                placeholder="Describe tone, format, constraints, or expertise..."
                className="rounded-xl border-[var(--gemini-border)] bg-[var(--gemini-bg)] p-3"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCreating(false)}
                className="rounded-full px-4"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="rounded-full bg-[var(--gemini-accent)] px-5 text-[var(--gemini-accent-fg)] hover:bg-[var(--gemini-accent)]/90"
              >
                Save Gem
              </Button>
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
