"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@repo/ui/utils";

const THEME_OPTIONS = [
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
  { id: "system", label: "Auto", Icon: Laptop },
] as const;

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const current = theme ?? "dark";

  return (
    <div className="px-2 py-1">
      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-gemini-text-subtle">
        Theme
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-gemini-surface p-1">
        {THEME_OPTIONS.map(({ id, label, Icon }) => {
          const active = current === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTheme(id)}
              className={cn(
                "flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-gemini-surface-elevated text-gemini-text shadow-xs"
                  : "text-gemini-text-muted hover:text-gemini-text",
              )}
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
