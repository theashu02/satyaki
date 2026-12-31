export const WORKSPACE_SHELL_STYLES = {
  root: "flex h-dvh w-full overflow-hidden bg-gemini-bg text-gemini-text",
  main: "relative flex min-w-0 flex-1 flex-col overflow-hidden",
} as const;

export const CHAT_HOME_WELCOME_STYLES = {
  root: "relative flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-4 pb-3 pt-4 sm:justify-center sm:px-6 sm:pb-12 md:pt-14",
  backdrop: "lm-glow-backdrop pointer-events-none absolute inset-0",
  stack:
    "relative z-10 mx-auto flex w-full max-w-165 flex-1 flex-col items-center justify-between sm:flex-initial sm:justify-center md:mt-16",
  headerGroup: "flex w-full flex-1 flex-col items-center justify-center sm:contents",
  headingWrap: "animate-gemini-enter order-1 mb-6 text-center sm:mb-7",
  tempHeader: "flex flex-col items-center gap-2",
  tempIcon: "size-7 text-gemini-text-muted",
  tempTitle:
    "text-[30px] font-normal leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[36px]",
  tempDesc: "text-sm text-gemini-text-subtle",
  defaultHeader: "flex flex-col items-center gap-3",
  defaultLogo: "size-8 sm:hidden",
  defaultTitle:
    "text-[32px] font-normal leading-[1.22] tracking-[-0.015em] text-gemini-text sm:text-[36px]",
  suggestionsGroup:
    "animate-gemini-enter order-2 mt-6 flex w-full max-w-160 flex-col sm:order-4 sm:mt-6",
  suggestionRow:
    "group flex h-12 w-full items-center justify-between gap-2 rounded-full pl-4 pr-2 transition-colors duration-200 hover:bg-gemini-surface-hover",
  suggestionBtn:
    "flex h-full min-w-0 flex-1 items-center justify-start gap-3 rounded-full px-0 text-left text-[14px] font-normal text-gemini-text hover:bg-transparent hover:text-gemini-text dark:hover:bg-transparent",
  suggestionIcon: "size-4.5 shrink-0 text-gemini-text-muted",
  suggestionText: "truncate",
  dismissBtn:
    "size-7 shrink-0 rounded-full text-gemini-text-subtle opacity-0 transition-opacity hover:bg-foreground/10 hover:text-gemini-text group-hover:opacity-100 focus-visible:opacity-100",
  dismissIcon: "size-3.5",
  toggleWrap: "order-3 mb-3 shrink-0 sm:mb-0 sm:mt-3.5",
  composerWrap: "order-4 w-full shrink-0 sm:order-2",
} as const;

export const CHAT_SPARK_TOGGLE_STYLES = {
  list: "h-9 gap-1 rounded-full bg-transparent p-0",
  trigger:
    "h-9 min-w-14 rounded-full border-0 px-3.5 text-[13.5px] font-normal text-gemini-text-muted transition-colors duration-200 hover:text-gemini-text data-active:bg-gemini-surface-elevated data-active:text-gemini-text data-active:shadow-none dark:data-active:bg-[#333537]",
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
