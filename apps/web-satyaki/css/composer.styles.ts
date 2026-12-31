export const COMPOSER_STYLES = {
  root: "satyaki-composer-grid relative isolate w-full rounded-[32px] border font-light transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none",
  layoutMultiline: "px-4 pb-2.5 pt-3.5 sm:px-4.5 sm:pb-3 sm:pt-3.5",
  layoutSingleLine: "px-3 py-2.5 sm:px-3 sm:py-3",
  themeImage:
    "border-black/8 bg-white/75 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.1)] backdrop-blur-[26px] dark:border-transparent dark:bg-white/10 dark:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.16)]",
  themeChat:
    "border-gemini-composer-border/75 bg-gemini-composer shadow-gemini-composer dark:border-transparent",
  dragging: "border-gemini-accent ring-2 ring-gemini-accent/25",
  notice:
    "col-span-full mx-2 mt-1.5 rounded-xl bg-gemini-surface px-3 py-1.5 text-xs text-gemini-text-muted",
} as const;

export const COMPOSER_CHIPS_STYLES = {
  bar: "satyaki-composer-chips no-scrollbar flex w-full flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-1",
  badge:
    "h-7 max-w-50 gap-2 bg-gemini-surface border-gemini-border px-2.5 text-xs font-normal text-gemini-text",
  thumb: "size-4 rounded object-cover",
  paperclip: "size-3.5 shrink-0 text-gemini-text-muted",
  truncate: "truncate",
  removeBtn:
    "shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text",
  removeIcon: "size-3",
} as const;

export const COMPOSER_INPUT_STYLES = {
  root: "satyaki-composer-text relative flex min-w-0 items-start",
  textarea:
    "no-scrollbar block min-h-7 w-full resize-none border-0 bg-transparent py-0.5 text-[15.5px] leading-6 text-gemini-text placeholder:truncate placeholder:text-gemini-text-subtle focus:outline-none sm:text-[16px]",
  textareaWithToggle: "pr-8",
  textareaDefault: "pr-1",
  expandBtn:
    "absolute right-0 top-0 size-7 rounded-full text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text",
  expandIcon: "size-3.5",
} as const;

export const COMPOSER_LEADING_STYLES = {
  root: "satyaki-composer-leading flex min-w-0 items-center gap-1.5",
  toolChip:
    "group/chip inline-flex h-9 max-w-full min-w-0 shrink items-center gap-1.5 rounded-full border-0 bg-black/8 px-3 py-0 text-[14px] font-medium text-gemini-text transition-colors duration-150 hover:bg-black/14 hover:text-gemini-text disabled:pointer-events-none disabled:opacity-55 motion-reduce:transition-none dark:bg-white/12 dark:text-[#e6e6e6] dark:hover:bg-white/18",
  chipLabel: "truncate font-normal",
  chipRemove:
    "inline-flex size-4 shrink-0 items-center justify-center rounded-full text-current opacity-75 transition-opacity duration-150 sm:hidden sm:opacity-85 sm:group-hover/chip:inline-flex sm:group-focus-visible/chip:inline-flex",
  chipRemoveIcon: "size-3.5",
} as const;

export const COMPOSER_ACTIONS_STYLES = {
  root: "satyaki-composer-trailing flex shrink-0 items-center gap-1",
  modelPicker: "hidden sm:inline-flex",
  micBtn:
    "size-9 shrink-0 rounded-full text-gemini-text-muted transition-colors duration-200 hover:bg-gemini-surface-hover hover:text-gemini-text",
  micIcon: "size-4.75",
  sendBtn:
    "size-9 shrink-0 rounded-full bg-gemini-accent text-gemini-accent-fg transition-transform duration-150 hover:bg-gemini-accent/90 active:scale-95 disabled:opacity-50",
  sendIcon: "size-4.5",
} as const;

export const UPLOAD_TOOLS_STYLES = {
  icon: "size-4 shrink-0",
  separator: "my-1 bg-gemini-border/60",
  trigger: "size-9 shrink-0 rounded-full",
  triggerActive:
    "bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active",
  triggerIdle:
    "text-gemini-text-muted hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10",
  plusIcon: "size-5.5 transition-transform duration-200",
  plusOpen: "rotate-45",
  menuSurface:
    "no-scrollbar max-h-84 w-58 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[20px] border border-gemini-border/65 bg-gemini-composer p-2 shadow-gemini-elevated ring-0",
  item: "cursor-pointer items-center gap-2 rounded-lg p-2 text-gemini-text transition-colors duration-150 focus:bg-gemini-surface-hover focus:text-gemini-text motion-reduce:transition-none",
  label: "min-w-0 flex-1 truncate text-[13px] leading-4.25 font-light text-gemini-text",
  checkTrail: "size-4 shrink-0 text-gemini-text",
} as const;
