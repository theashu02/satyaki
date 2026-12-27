export const COMPOSER_STYLES = {
  root: "relative isolate w-full rounded-[32px] border transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none font-light",
  layoutMultiline: "px-4 pt-3.5 pb-2.5 sm:px-4.5 sm:pt-3.5 sm:pb-3",
  layoutSingleLine: "px-3 py-2.5 sm:px-3 sm:py-3",
  themeImage:
    "border-black/8 bg-white/75 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.1)] backdrop-blur-[26px] dark:border-transparent dark:bg-white/10 dark:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.16)]",
  themeChat:
    "border-gemini-composer-border/75 bg-gemini-composer shadow-gemini-composer dark:border-transparent",
  dragging: "border-gemini-accent ring-gemini-accent/25 ring-2",
  hiddenInput: "hidden",
  grid: "satyaki-composer-grid",
  notice: "bg-gemini-surface text-gemini-text-muted mx-2 mt-1.5 rounded-xl px-3 py-1.5 text-xs",
} as const;

export const COMPOSER_ACTIONS_STYLES = {
  root: "satyaki-composer-trailing flex shrink-0 items-center gap-1",
  modelPickerWrap: "hidden sm:block",
} as const;

export const COMPOSER_CHIPS_STYLES = {
  bar: "satyaki-composer-chips no-scrollbar flex w-full flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-1",
  badgeBase: "h-7 bg-gemini-surface text-xs text-gemini-text",
  removeBtn:
    "shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text",
  removeIcon: "size-3",
  gemBadge: "gap-1.5 px-3 font-medium",
  gemIcon: "size-3.5",
  connectorBadge: "shrink-0 gap-1.5 border border-gemini-accent/30 px-2.5 font-medium",
  connectorIcon: "text-gemini-accent",
  connectorName: "max-w-36 truncate",
  editTargetBadge: "max-w-60 gap-2 border-gemini-border px-2.5 font-normal",
  attachmentBadge: "max-w-50 gap-2 border-gemini-border px-2.5 font-normal",
  thumb: "size-4 rounded object-cover",
  paperclip: "size-3.5 shrink-0 text-gemini-text-muted",
  truncate: "truncate",
} as const;

export const COMPOSER_DICTATION_INPUT_STYLES = {
  root: "satyaki-composer-text relative min-w-0",
  inputWrap: "transition-opacity duration-250 ease-linear motion-reduce:transition-none",
  inputHidden: "pointer-events-none opacity-0",
  inputVisible: "opacity-100",
  waveOverlay: "pointer-events-none absolute inset-0 flex items-center",
  waveSkeletonWrap: "flex h-6 w-full items-center px-6",
  waveSkeleton: "h-1 w-full motion-reduce:animate-none",
} as const;

export const BUTTERFLY_WAVE_STYLES = {
  container: "gemini-butterfly-wave flex h-6 w-full items-center justify-center overflow-hidden",
  canvas: "block",
} as const;

export const COMPOSER_SEND_STYLES = {
  stopBtn: "size-9 shrink-0 rounded-full bg-gemini-surface-hover text-gemini-text hover:opacity-90",
  stopIcon: "size-3.5 fill-current",
  sendBtn:
    "size-9 shrink-0 rounded-full bg-gemini-accent text-gemini-accent-fg transition-transform duration-150 hover:bg-gemini-accent/90 active:scale-95 disabled:opacity-50",
  sendIcon: "size-4.5",
} as const;

export const COMPOSER_TEXT_INPUT_STYLES = {
  root: "satyaki-composer-text relative flex min-w-0 items-start",
  textarea:
    "no-scrollbar block min-h-7 w-full resize-none border-0 bg-transparent py-0.5 text-[15.5px] leading-6 text-gemini-text placeholder:truncate placeholder:text-gemini-text-subtle focus:outline-none sm:text-[16px]",
  textareaWithToggle: "pr-8",
  textareaDefault: "pr-1",
  expandBtn:
    "absolute right-0 top-0 size-7 rounded-full text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text",
  expandIcon: "size-3.5",
} as const;

export const COMPOSER_TOOL_CHIP_STYLES = {
  base: "group/chip inline-flex max-w-full min-w-0 shrink items-center rounded-full border-0 bg-black/8 py-0 font-medium text-gemini-text transition-colors duration-150 hover:bg-black/14 hover:text-gemini-text active:translate-y-0 disabled:pointer-events-none disabled:opacity-55 motion-reduce:transition-none dark:bg-white/12 dark:text-[#e6e6e6] dark:hover:bg-white/18",
  sizes: {
    sm: "h-7 gap-1.5 px-2.5 text-xs",
    md: "h-9 gap-1.5 px-3 text-[14px]",
  },
  leadingIcon: "inline-flex shrink-0 items-center",
  label: "truncate font-normal",
  removeWrap:
    "inline-flex size-4 shrink-0 items-center justify-center rounded-full text-current opacity-75 transition-opacity duration-150 sm:hidden sm:opacity-85 sm:group-hover/chip:inline-flex sm:group-focus-visible/chip:inline-flex",
  removeIcon: "size-5",
} as const;

export const COMPOSER_TOOL_CONTROLS_STYLES = {
  root: "satyaki-composer-leading flex min-w-0 items-center gap-1.5",
} as const;

export const DICTATION_MIC_STYLES = {
  wrapper: "gemini-mic-wrapper relative inline-flex size-9 shrink-0 items-center justify-center",
  halo: "gemini-mic-halo-base",
  btnBase:
    "gemini-mic-btn relative z-1 size-9 shrink-0 rounded-full transition-colors duration-200",
  btnListening:
    "text-(--gemini-dictation-on-container) hover:bg-transparent hover:text-(--gemini-dictation-on-container)",
  btnStarting: "text-gemini-text hover:bg-transparent",
  btnIdle: "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  iconWrap: "relative inline-flex size-5 items-center justify-center",
  micIcon: "gemini-mic-icon-glyph size-4.75 transition-[opacity,transform] duration-200 ease-out",
  micHidden: "scale-50 opacity-0",
  micVisible: "scale-100 opacity-100",
  stopIcon:
    "gemini-mic-stop-glyph absolute size-3 fill-current stroke-[2.25] transition-[opacity,transform] duration-200 ease-out",
} as const;

export const IMAGE_CONTROLS_STYLES = {
  trigger:
    "h-9 shrink-0 rounded-full text-gemini-text-muted transition-colors duration-150 hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10",
  triggerActive:
    "gap-1.5 bg-black/8 px-3 text-[12.5px] font-medium text-gemini-text dark:bg-white/12",
  triggerIdle: "size-9 p-0",
  triggerIcon: "size-4 shrink-0",
  content:
    "w-56 rounded-3xl border border-gemini-border/70 bg-gemini-surface-elevated p-2 shadow-gemini-elevated ring-0",
  label: "px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle",
  item: "rounded-xl py-1.5 pl-3 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text",
  separator: "my-1.5 bg-gemini-border/60",
  modelRow: "flex items-center justify-between px-3 py-1 text-[11px] text-gemini-text-subtle",
  modelName: "font-medium text-gemini-text-muted",
} as const;

export const IMAGE_TEMPLATE_PROMPT_STYLES = {
  root: "satyaki-composer-text flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-2 py-0.5 text-[16px] leading-8 text-gemini-text sm:text-[17px]",
  imageChip:
    "inline-flex h-8 max-w-44 items-center gap-1.5 rounded-full bg-black/10 pl-1 pr-2 text-[14px] text-gemini-text dark:bg-white/14",
  imageThumb: "size-6 shrink-0 rounded-full object-cover",
  imageName: "truncate",
  removeBtn:
    "shrink-0 rounded-full p-0.5 opacity-75 transition-opacity hover:bg-white/15 hover:opacity-100",
  removeIcon: "size-3",
  addPhotoBtn:
    "inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-gemini-text-muted/65 px-2.5 text-[15px] font-normal text-gemini-text transition-colors duration-150 hover:border-gemini-text hover:bg-black/6 dark:hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
  addPhotoIcon: "size-4 shrink-0 opacity-85",
  handleTrigger:
    "inline-flex h-8 items-center gap-1 rounded-full bg-black/8 px-2.5 text-[15px] font-normal text-gemini-text transition-colors duration-150 hover:bg-black/14 dark:bg-white/12 dark:hover:bg-white/18 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
  chevronIcon: "size-3.5 shrink-0 opacity-75",
  menuContent:
    "no-scrollbar max-h-72 w-60 overflow-y-auto rounded-2xl border border-gemini-border/60 bg-gemini-surface-elevated/92 p-1.5 shadow-2xl backdrop-blur-2xl ring-0",
  menuItem:
    "flex items-center gap-2.5 rounded-xl py-1.5 pl-2 pr-9 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text",
  optionThumbWrap: "relative size-7 shrink-0 overflow-hidden rounded-[8px] bg-gemini-surface",
  optionThumb: "object-cover",
  optionHandle: "min-w-0 flex-1 truncate font-medium",
  editBtn:
    "inline-flex size-7 items-center justify-center rounded-full text-gemini-text-muted transition-colors duration-150 hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10",
  editIcon: "size-3.5",
} as const;

export const MENTIONS_POPOVER_STYLES = {
  iconBase: "flex size-5 shrink-0 items-center justify-center",
  iconAccent: "text-gemini-accent",
  iconBlue: "text-gemini-brand-blue",
  iconPurple: "text-gemini-brand-purple",
  iconGreen: "text-gemini-brand-green",
  iconRed: "text-gemini-brand-red",
  iconRose: "text-gemini-brand-rose",
  iconCyan: "text-gemini-brand-cyan",
  iconMuted: "text-gemini-text-muted",
  iconSize: "size-4",
  rowBase:
    "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-100 motion-reduce:transition-none",
  rowActive: "bg-gemini-surface-hover text-gemini-text",
  rowIdle: "text-gemini-text hover:bg-gemini-surface-hover/70",
  rowText: "flex min-w-0 flex-1 items-baseline gap-2.5",
  rowLabel: "shrink-0 text-[13.5px] font-medium text-gemini-text",
  rowDesc: "min-w-0 flex-1 truncate text-[13px] text-gemini-text-subtle",
  container:
    "fixed z-50 overflow-hidden rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated/98 p-2 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.48)] backdrop-blur-xl ring-1 ring-foreground/4",
  heading: "px-3 pb-1.5 pt-1 text-xs font-medium text-gemini-text-subtle",
  listWrap: "relative",
  list: "no-scrollbar space-y-0.5 overflow-y-auto",
  overflowFade:
    "pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-gemini-surface-elevated via-gemini-surface-elevated/70 to-transparent",
} as const;

export const MODEL_PICKER_STYLES = {
  searchChip: "max-w-48 sm:max-w-56",
  chevron: "size-3.5 shrink-0 opacity-75",
  trigger:
    "h-9 max-w-44 gap-1.5 rounded-full border border-transparent px-3 text-xs font-medium text-gemini-text-muted transition-[background-color,border-color,color] duration-150 hover:border-gemini-border/60 hover:bg-gemini-surface-hover hover:text-gemini-text disabled:opacity-55 motion-reduce:transition-none sm:max-w-56 sm:text-[13.5px]",
  dot: "size-1.5 shrink-0 rounded-full bg-gemini-text-subtle/70",
  label: "truncate",
  list: "no-scrollbar max-h-84 overflow-y-auto",
} as const;

export const PICKER_OPTION_STYLES = {
  menuSurface:
    "no-scrollbar w-58 max-w-[calc(100vw-1.5rem)] rounded-[20px] border border-gemini-border/65 bg-gemini-composer p-2 shadow-gemini-elevated ring-0",
  item: "text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text cursor-pointer items-center gap-2 rounded-lg p-2 transition-colors duration-150 motion-reduce:transition-none",
  iconWrap: "text-gemini-text flex size-5 shrink-0 items-center justify-center",
  checkLead: "size-4.5",
  textWrap: "min-w-0 flex-1",
  label: "text-gemini-text block truncate text-[13px] leading-4.25 font-light",
  meta: "text-gemini-text/55 block truncate text-[12px] leading-4.25 font-normal",
  checkTrail: "text-gemini-text size-4 shrink-0",
} as const;

export const UPLOAD_TOOLS_STYLES = {
  icon: "size-4",
  trigger: "size-9 shrink-0 rounded-full",
  triggerActive:
    "bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active",
  triggerIdle:
    "text-gemini-text-muted hover:text-gemini-text hover:bg-black/8 dark:hover:bg-white/10",
  plusIcon: "size-5.5 transition-transform duration-200",
  plusOpen: "rotate-45",
} as const;
