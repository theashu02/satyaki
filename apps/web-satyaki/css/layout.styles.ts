export const ROOT_LAYOUT_STYLES = {
  html: "h-full font-sans antialiased",
  body: "flex min-h-full flex-col bg-background font-sans text-foreground selection:bg-gemini-surface-active selection:text-gemini-surface-active-fg",
} as const;

export const HOME_PAGE_STYLES = {
  root: "relative flex min-h-dvh flex-1 flex-col items-center justify-center overflow-hidden bg-background px-4 py-16",
  backdrop: "lm-glow-backdrop pointer-events-none absolute inset-0",
  main: "animate-gemini-enter relative z-10 flex w-full max-w-lg flex-col items-center text-center",
  brandPill:
    "mb-5 inline-flex items-center gap-2 rounded-full bg-gemini-surface px-4 py-1.5 text-sm font-medium text-gemini-text ring-1 ring-gemini-border",
  brandIcon: "size-4 text-gemini-brand-blue",
  heading: "font-heading text-3xl font-medium tracking-tight text-gemini-text sm:text-4xl",
  subtitle: "mt-3 max-w-md text-sm leading-relaxed text-gemini-text-muted sm:text-base",
  actionsWrap: "mt-8",
  actionsRow: "flex flex-wrap items-center justify-center gap-3",
  primaryAction: "h-10 rounded-full px-6",
  secondaryAction:
    "h-10 rounded-full border-gemini-border bg-gemini-surface-elevated px-6 text-gemini-text hover:bg-gemini-surface-hover",
  actionIcon: "size-4",
  actionsSkeleton: "h-10 w-48 rounded-full",
} as const;
