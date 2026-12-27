import type { McpProviderId } from "@satyaki/types";

export const CHAT_ACTIONS_MENU_STYLES = {
  content:
    "w-40 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0",
  item: "gap-2.5 rounded-xl px-3 py-2 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text",
  destructiveItem: "gap-2.5 rounded-xl px-3 py-2 text-[13px]",
  icon: "size-4",
} as const;

export const INLINE_RENAME_FORM_STYLES = {
  input: "h-8 rounded-full border-gemini-accent bg-gemini-bg focus-visible:ring-0",
} as const;

export const MCP_PROVIDER_ICON_STYLES = {
  tones: {
    database:
      "bg-gemini-brand-blue/16 text-gemini-brand-blue ring-1 ring-gemini-brand-blue/25",
    notion: "bg-gemini-surface text-gemini-text ring-1 ring-gemini-border",
    linear:
      "bg-gemini-brand-purple/16 text-gemini-brand-purple ring-1 ring-gemini-brand-purple/25",
    slack:
      "bg-gemini-brand-rose/16 text-gemini-brand-rose ring-1 ring-gemini-brand-rose/25",
    figma:
      "bg-gemini-brand-cyan/16 text-gemini-brand-cyan ring-1 ring-gemini-brand-cyan/25",
    github: "bg-gemini-surface text-gemini-text ring-1 ring-gemini-border",
    firecrawl:
      "bg-gemini-brand-yellow/16 text-gemini-brand-yellow ring-1 ring-gemini-brand-yellow/25",
    himalayas:
      "bg-gemini-brand-blue/16 text-gemini-brand-blue ring-1 ring-gemini-brand-blue/25",
    ashby:
      "bg-gemini-brand-purple/16 text-gemini-brand-purple ring-1 ring-gemini-brand-purple/25",
    vercel: "bg-gemini-surface text-gemini-text ring-1 ring-gemini-border",
    custom:
      "bg-gemini-brand-green/16 text-gemini-brand-green ring-1 ring-gemini-brand-green/25",
  } satisfies Record<McpProviderId, string>,
  tile: "relative flex shrink-0 items-center justify-center rounded-xl",
  tileSm: "size-8",
  tileMd: "size-10",
  iconSm: "size-4",
  iconMd: "size-4.5",
  vercelFill: "fill-current",
  statusDot:
    "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-gemini-surface-elevated",
} as const;

export const RESIZABLE_SIDE_PANEL_STYLES = {
  aside:
    "relative hidden h-full shrink-0 border-l border-gemini-border bg-gemini-bg lg:flex lg:flex-col",
  handle:
    "group absolute inset-y-0 -left-2 z-20 flex w-1.5 touch-none select-none cursor-col-resize items-center justify-center outline-none transition-colors hover:bg-gemini-accent/15 focus-visible:bg-gemini-accent/15 active:bg-gemini-accent/25",
  grip: "h-10 w-1 rounded-full bg-gemini-border transition-colors group-hover:bg-gemini-accent group-focus-visible:bg-gemini-accent",
} as const;

export const SETTINGS_POPOVER_BODY_STYLES = {
  separator: "my-1 bg-gemini-border/70",
  itemStart:
    "h-auto w-full justify-start rounded-xl px-3 py-2 text-left text-[13px] font-normal text-gemini-text hover:bg-gemini-surface-hover",
  itemStartGap:
    "h-auto w-full justify-start gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-normal text-gemini-text hover:bg-gemini-surface-hover",
  itemBetween:
    "h-auto w-full justify-between rounded-xl px-3 py-2 text-left text-[13px] font-normal text-gemini-text hover:bg-gemini-surface-hover",
  chevronIcon: "size-4 text-gemini-text-subtle",
  checkIcon: "size-4 text-gemini-accent",
  helpIcon: "size-4 text-gemini-text-muted",
} as const;

export const THEME_SWITCHER_STYLES = {
  root: "px-2 py-1",
  label: "mb-1.5 text-[11px] font-medium uppercase tracking-wider text-gemini-text-subtle",
  list: "grid h-auto w-full grid-cols-3 gap-1 rounded-xl bg-gemini-surface p-1",
  trigger:
    "h-auto gap-1 rounded-lg py-1.5 text-xs font-medium text-gemini-text-muted hover:text-gemini-text data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated",
  icon: "size-3.5",
} as const;
