"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Code2,
  Compass,
  GraduationCap,
  Pencil,
  Plus,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { Textarea } from "@repo/ui/textarea";
import { APP_ROUTES, type GeminiGem } from "@/common";
import { GEMS_VIEW_STYLES } from "@/css/views.styles";
import { createAndSelectGemThunk, selectGemThunk, selectGems } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const GEM_ICONS: Record<GeminiGem["icon"], LucideIcon> = {
  code: Code2,
  pen: Pencil,
  graduation: GraduationCap,
  compass: Compass,
  sparkles: Sparkles,
};

export function GemsView() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const gems = useAppSelector(selectGems);
  const [creating, setCreating] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    if (!name) return;
    const description = String(formData.get("description") ?? "").trim();
    const instruction = String(formData.get("instruction") ?? "").trim();

    dispatch(
      createAndSelectGemThunk({
        name,
        description: description || "Custom Gem tailored to your workflow.",
        instruction: instruction || "Respond concisely with practical structure.",
        accentColor: "var(--gemini-brand-blue)",
        icon: "sparkles",
        isCustom: true,
      }),
    );
    setCreating(false);
    router.push(APP_ROUTES.chat);
  };

  return (
    <div className={GEMS_VIEW_STYLES.scroll}>
      <div className={GEMS_VIEW_STYLES.inner}>
        <div className={GEMS_VIEW_STYLES.header}>
          <div>
            <h1 className={GEMS_VIEW_STYLES.title}>Gem manager</h1>
            <p className={GEMS_VIEW_STYLES.subtitle}>
              Customize versions of Satyaki with specialized instructions for repeat tasks
            </p>
          </div>
          <Button
            onClick={() => setCreating((prev) => !prev)}
            className={GEMS_VIEW_STYLES.newBtn}
          >
            <Plus className={GEMS_VIEW_STYLES.plusIcon} />
            <span>New Gem</span>
          </Button>
        </div>

        {creating ? (
          <form onSubmit={handleSubmit} className={GEMS_VIEW_STYLES.form}>
            <div className={GEMS_VIEW_STYLES.formGrid}>
              <div>
                <label className={GEMS_VIEW_STYLES.label}>Gem name</label>
                <Input
                  name="name"
                  required
                  placeholder="e.g., API Architect"
                  className={GEMS_VIEW_STYLES.input}
                />
              </div>
              <div>
                <label className={GEMS_VIEW_STYLES.label}>Short description</label>
                <Input
                  name="description"
                  placeholder="What this Gem helps you accomplish"
                  className={GEMS_VIEW_STYLES.input}
                />
              </div>
            </div>
            <div>
              <label className={GEMS_VIEW_STYLES.label}>Instructions</label>
              <Textarea
                name="instruction"
                rows={3}
                placeholder="Describe tone, format, constraints, or expertise..."
                className={GEMS_VIEW_STYLES.textarea}
              />
            </div>
            <div className={GEMS_VIEW_STYLES.formActions}>
              <Button
                variant="ghost"
                onClick={() => setCreating(false)}
                className={GEMS_VIEW_STYLES.cancelBtn}
              >
                Cancel
              </Button>
              <Button variant="outline" className={GEMS_VIEW_STYLES.saveBtn}>
                Save Gem
              </Button>
            </div>
          </form>
        ) : null}

        <div className={GEMS_VIEW_STYLES.grid}>
          {gems.map((gem) => {
            const GemIcon = GEM_ICONS[gem.icon];
            return (
              <Link
                key={gem.id}
                href={APP_ROUTES.chat}
                onClick={() => dispatch(selectGemThunk(gem.id))}
                className={GEMS_VIEW_STYLES.card}
              >
                <div>
                  <span
                    className={GEMS_VIEW_STYLES.cardIconWrap}
                    style={{ backgroundColor: gem.accentColor }}
                  >
                    <GemIcon className={GEMS_VIEW_STYLES.cardIcon} />
                  </span>
                  <h2 className={GEMS_VIEW_STYLES.cardTitle}>{gem.name}</h2>
                  <p className={GEMS_VIEW_STYLES.cardDesc}>{gem.description}</p>
                </div>
                <span className={GEMS_VIEW_STYLES.cardCta}>Start chat →</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
