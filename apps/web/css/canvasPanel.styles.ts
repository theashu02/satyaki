export const CANVAS_PANEL_STYLES = {
  header:
    "border-gemini-border flex h-14 shrink-0 items-center justify-between gap-2 border-b px-4",
  lead: "flex min-w-0 items-center gap-2.5",
  kindIcon: "text-gemini-accent size-5 shrink-0",
  titleWrap: "min-w-0",
  title: "text-gemini-text truncate text-sm font-medium",
  language: "text-gemini-text-subtle truncate text-xs tracking-wider uppercase",
  actions: "flex items-center gap-1.5",
  iconBtn:
    "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text rounded-full",
  icon: "size-4",
  copiedIcon: "text-gemini-success size-4",
  body: "bg-gemini-surface/40 min-h-0 flex-1 overflow-hidden",
  iframe: "bg-gemini-preview h-full w-full border-0",
  previewScroll: "gemini-scrollbar h-full overflow-y-auto p-4 sm:p-2",
  previewCard: "bg-gemini-surface-elevated mx-auto max-w-full rounded-2xl p-5 shadow-xs sm:p-5",
  textarea:
    "gemini-scrollbar text-gemini-text h-full w-full resize-none rounded-none border-0 bg-transparent p-5 font-mono text-xs leading-6 shadow-none focus-visible:ring-0 dark:bg-transparent",
  mobileAside: "border-gemini-border bg-gemini-bg fixed inset-0 z-40 flex flex-col border-l",
} as const;
