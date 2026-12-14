"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { APP_ROUTES } from "@/common/config/routes";
import type { GeminiGem } from "@/common/types";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectGems } from "@/store/selectors";
import { createAndSelectGemThunk, selectGemThunk } from "@/store/thunks";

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

export function GemsView() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const gems = useAppSelector(selectGems);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instruction, setInstruction] = useState("");

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    dispatch(
      createAndSelectGemThunk({
        name: name.trim(),
        description:
          description.trim() || "Custom Gem tailored to your workflow.",
        instruction:
          instruction.trim() || "Respond concisely with practical structure.",
        accentColor: "var(--gemini-brand-blue)",
        icon: "sparkles",
        isCustom: true,
      }),
    );
    setName("");
    setDescription("");
    setInstruction("");
    setCreating(false);
    router.push(APP_ROUTES.chat);
  };

  return (
    <div className="gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-230 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-normal text-gemini-text">
              Gem manager
            </h1>
            <p className="text-sm text-gemini-text-muted">
              Customize versions of Satyaki with specialized instructions for
              repeat tasks
            </p>
          </div>
          <Button
            type="button"
            onClick={() => setCreating((prev) => !prev)}
            className="h-10 rounded-full bg-gemini-accent px-5 text-gemini-accent-fg hover:bg-gemini-accent/90"
          >
            <Plus className="size-4" />
            <span>New Gem</span>
          </Button>
        </div>

        {creating ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-3xl border border-gemini-border bg-gemini-surface p-5"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gemini-text-muted">
                  Gem name
                </label>
                <Input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g., API Architect"
                  className="h-10 rounded-xl border-gemini-border bg-gemini-bg"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-gemini-text-muted">
                  Short description
                </label>
                <Input
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What this Gem helps you accomplish"
                  className="h-10 rounded-xl border-gemini-border bg-gemini-bg"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gemini-text-muted">
                Instructions
              </label>
              <Textarea
                rows={3}
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                placeholder="Describe tone, format, constraints, or expertise..."
                className="rounded-xl border-gemini-border bg-gemini-bg p-3"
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
                className="rounded-full bg-gemini-accent px-5 text-gemini-accent-fg hover:bg-gemini-accent/90"
              >
                Save Gem
              </Button>
            </div>
          </form>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gems.map((gem) => (
            <Link
              key={gem.id}
              href={APP_ROUTES.chat}
              onClick={() => dispatch(selectGemThunk(gem.id))}
              className="flex flex-col justify-between rounded-3xl border border-gemini-border bg-gemini-surface/70 p-5 text-left transition-colors hover:bg-gemini-surface-hover"
            >
              <div>
                <span
                  className="mb-4 flex size-10 items-center justify-center rounded-full text-gemini-on-brand"
                  style={{ backgroundColor: gem.accentColor }}
                >
                  {renderGemIcon(gem.icon)}
                </span>
                <h2 className="text-base font-medium text-gemini-text">
                  {gem.name}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-gemini-text-muted">
                  {gem.description}
                </p>
              </div>
              <span className="mt-4 text-xs font-medium text-gemini-accent">
                Start chat →
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
