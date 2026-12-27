"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { THEME_SWITCHER_STYLES } from "@/css/shared.styles";

const THEME_OPTIONS = [
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
  { id: "system", label: "Auto", Icon: Laptop },
] as const;

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const current = theme ?? "dark";

  return (
    <div className={THEME_SWITCHER_STYLES.root}>
      <div className={THEME_SWITCHER_STYLES.label}>
        Theme
      </div>
      <Tabs value={current} onValueChange={setTheme}>
        <TabsList className={THEME_SWITCHER_STYLES.list}>
          {THEME_OPTIONS.map(({ id, label, Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              className={THEME_SWITCHER_STYLES.trigger}
            >
              <Icon className={THEME_SWITCHER_STYLES.icon} />
              <span>{label}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}
