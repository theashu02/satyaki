"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";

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
      <Tabs value={current} onValueChange={(next) => setTheme(next)}>
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl bg-gemini-surface p-1">
          {THEME_OPTIONS.map(({ id, label, Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="h-auto gap-1 rounded-lg py-1.5 text-xs font-medium text-gemini-text-muted hover:text-gemini-text data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}
