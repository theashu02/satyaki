export const WORKSPACE_SHELL_STYLES = {
  root: "flex h-dvh w-full overflow-hidden bg-gemini-bg text-gemini-text",
  main: "relative flex min-w-0 flex-1 flex-col overflow-hidden",
} as const;

export const SATYAKI_HEADER_STYLES = {
  header: "z-20 flex h-14 items-center justify-between gap-2 bg-gemini-bg px-3 sm:px-5",
  headerOverlay:
    "relative shrink-0 md:pointer-events-none md:absolute md:inset-x-0 md:top-0 md:bg-transparent",
  headerFlow: "relative shrink-0",
  left: "pointer-events-auto flex min-w-0 items-center gap-1 sm:gap-2",
  menuBtn:
    "size-10 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text md:hidden",
  menuIcon: "size-5",
  mobileBrandWrap: "flex min-w-0 items-center gap-0.5 md:hidden",
  mobileBrandLink:
    "block max-w-28 truncate rounded-full px-1.5 py-1 text-[17px] font-medium tracking-[-0.02em] text-gemini-text transition-colors hover:bg-gemini-surface-hover",
  mobilePicker: "sm:hidden",
  tempBadge:
    "h-7 gap-1.5 border-gemini-border bg-gemini-surface px-3 text-xs font-medium text-gemini-text-muted",
  tempBadgeIcon: "size-3.5",
  tempLabelDesktop: "hidden sm:inline",
  tempLabelMobile: "sm:hidden",
  center: "pointer-events-auto mr-auto hidden min-w-0 max-w-85 md:block",
  renameInput: "w-60 px-3.5 text-center text-sm",
  titleBtn:
    "h-9 max-w-full gap-1.5 rounded-full px-3 text-sm font-medium text-gemini-text hover:bg-gemini-surface-hover",
  titleText: "truncate",
  chevronIcon: "size-4 shrink-0 text-gemini-text-subtle",
  right: "pointer-events-auto flex shrink-0 items-center gap-1",
  canvasBtn: "h-9 gap-1.5 rounded-full px-3 text-xs font-medium",
  canvasBtnActive:
    "bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active",
  canvasBtnIdle: "bg-gemini-surface text-gemini-text hover:bg-gemini-surface-hover",
  canvasIcon: "size-4",
  tempToggleBtn: "size-9.5 rounded-full",
  tempToggleActive: "bg-gemini-surface-active text-gemini-surface-active-fg",
  tempToggleIdle: "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  tempToggleIcon: "size-4.75",
  avatarBtn: "flex size-9 shrink-0 items-center justify-center rounded-full md:hidden",
  avatar: "size-full",
  avatarFallback: "bg-gemini-bg text-xs font-semibold text-gemini-text",
  popover:
    "w-60 gap-1 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-2 shadow-2xl ring-0",
} as const;

export const SATYAKI_ICONS_STYLES = {
  base: "shrink-0",
  streaming: "animate-gemini-sparkle",
} as const;
