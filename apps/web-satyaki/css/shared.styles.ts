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

export const MODEL_PICKER_STYLES = {
  chevron: "size-3.5 shrink-0 opacity-75",
  trigger:
    "h-9 max-w-44 gap-1.5 rounded-full border border-transparent px-3 text-xs font-medium text-gemini-text-muted transition-[background-color,border-color,color] duration-150 hover:border-gemini-border/60 hover:bg-gemini-surface-hover hover:text-gemini-text disabled:opacity-55 motion-reduce:transition-none sm:max-w-56 sm:text-[13.5px]",
  dot: "size-1.5 shrink-0 rounded-full bg-gemini-text-subtle/70",
  label: "truncate",
  menuSurface:
    "no-scrollbar max-h-84 w-58 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[20px] border border-gemini-border/65 bg-gemini-composer p-2 shadow-gemini-elevated ring-0",
  item: "cursor-pointer items-center gap-2 rounded-lg p-2 text-gemini-text transition-colors duration-150 focus:bg-gemini-surface-hover focus:text-gemini-text motion-reduce:transition-none",
  iconWrap: "flex size-5 shrink-0 items-center justify-center text-gemini-text",
  checkLead: "size-4.5",
  textWrap: "min-w-0 flex-1",
  itemLabel: "block truncate text-[13px] leading-4.25 font-light text-gemini-text",
  itemMeta: "block truncate text-[12px] leading-4.25 font-normal text-gemini-text/55",
} as const;

export const USER_AVATAR_STYLES = {
  avatar: "gemini-avatar-ring shrink-0 p-[1.5px] after:border-0",
  fallback: "size-full bg-gemini-bg text-xs font-semibold text-gemini-text",
} as const;
