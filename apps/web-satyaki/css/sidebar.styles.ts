export const SATYAKI_SIDEBAR_STYLES = {
  aside:
    "hidden shrink-0 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none motion-reduce:duration-0 md:block",
  asideExpanded: "w-64",
  asideCollapsed: "w-12",
  asideCollapsedOverlay: "w-13 md:fixed md:inset-y-0 md:left-0 md:z-30",
  sheetContent: "w-[min(84vw,320px)] border-r-0 bg-gemini-sidebar p-0 md:hidden",
  root: "flex h-full select-none flex-col text-gemini-text transition-colors duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none",
  rootExpanded: "bg-gemini-sidebar",
  rootCollapsed: "bg-transparent",
  scrollArea: "no-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-2",
  scrollAreaExpanded: "px-2.5",
  scrollAreaCollapsed: "flex flex-col items-center gap-0.5 px-1.5 pt-0.5",
  railIcon: "size-4.5 shrink-0",
  newChatExpanded: "mb-1 h-10 px-3 font-medium",
} as const;

export const SIDEBAR_HEADER_STYLES = {
  root: "flex shrink-0 items-center",
  rootExpanded: "h-14 justify-between px-3",
  rootCollapsed: "h-12 justify-center px-1.5",
  brandLink: "h-auto gap-2.5 rounded-full px-2 py-1.5 font-normal hover:bg-gemini-surface-hover",
  brandIcon: "size-6",
  brandLabel: "text-[19px] font-medium tracking-[-0.02em] text-gemini-text",
  actions: "flex items-center gap-0.5",
  iconBtn:
    "size-9 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  searchIcon: "size-4.5",
  toggleIcon: "size-4.75",
  openBtn: "group relative size-8 rounded-xl hover:bg-gemini-surface-hover",
  collapsedLogo:
    "size-7 transition-opacity duration-150 group-hover:opacity-0 motion-reduce:transition-none",
  collapsedPanelIcon:
    "absolute size-4 text-gemini-text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none",
} as const;

export const SIDEBAR_RAIL_BUTTON_STYLES = {
  base: "transition-colors duration-150 motion-reduce:transition-none",
  expanded: "h-9 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-normal",
  collapsed: "size-8 justify-center rounded-xl p-0",
  active: "bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active",
  idle: "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  label: "truncate",
} as const;

export const SIDEBAR_MORE_SECTION_STYLES = {
  trigger: "h-9 w-full justify-start gap-3 rounded-full px-3 text-[13.5px] font-normal",
  triggerActive: "bg-gemini-surface-active text-gemini-surface-active-fg",
  triggerIdle: "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  moreIcon: "size-4.5 shrink-0",
  label: "truncate",
  menuContent:
    "w-52 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0",
  menuItem:
    "gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text",
  menuIcon: "size-4 text-gemini-text-muted",
  notebooksWrap: "mt-4 pt-1",
  notebooksLabel: "px-3 pb-1 text-xs font-medium text-gemini-text-subtle",
} as const;

export const SIDEBAR_CHATS_LIST_STYLES = {
  row: "group relative",
  renameForm: "px-1 py-0.5",
  renameInput: "px-3 text-[13px]",
  rowSurface: "flex h-8.5 items-center justify-between rounded-full pr-1 transition-colors",
  rowActive: "bg-gemini-bg/80 text-gemini-text dark:bg-gemini-bg/90",
  rowIdle: "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  rowLink:
    "h-8.5 min-w-0 flex-1 justify-start gap-2 rounded-full pl-3 pr-1 text-left text-[13px] font-normal hover:bg-transparent hover:text-inherit",
  pinIcon: "size-3 shrink-0 opacity-75",
  menuBtn: "size-7 shrink-0 rounded-full transition-opacity hover:bg-foreground/10",
  menuBtnVisible: "opacity-100",
  menuBtnHover: "opacity-80 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100",
  smallIcon: "size-3.5",
  root: "mt-4 pt-2",
  header: "flex items-center justify-between px-2 pb-1",
  expandBtn:
    "h-auto gap-1.5 rounded-full px-1.5 py-1 text-xs font-medium text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  filterBtn: "size-7 rounded-full",
  filterBtnActive: "bg-gemini-surface-active text-gemini-surface-active-fg",
  filterBtnIdle: "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  filterMenu:
    "w-36 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0",
  filterItem:
    "rounded-xl py-1.5 pl-3 text-xs text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text",
  emptyText: "px-3.5 py-2 text-xs text-gemini-text-subtle",
  skeletonList: "space-y-1 px-2 py-1",
  skeletonRow: "h-7 w-full rounded-full",
  errorWrap: "flex items-center justify-between gap-2 px-3 py-1.5",
  errorText: "text-xs text-gemini-text-subtle",
  retryBtn:
    "h-auto rounded-full px-2 py-1 text-xs text-gemini-accent hover:bg-gemini-surface-hover",
  list: "space-y-0.5",
} as const;

export const SIDEBAR_FOOTER_STYLES = {
  root: "shrink-0",
  rootExpanded: "flex items-center justify-between gap-2 px-2.5 pb-3 pt-2",
  rootCollapsed: "flex flex-col items-center gap-1 px-1.5 pb-2.5 pt-1.5",
  settingsBtnExpanded:
    "size-9 shrink-0 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  settingsBtnCollapsed:
    "size-8 shrink-0 rounded-xl text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  settingsIconExpanded: "size-4.5",
  settingsIconCollapsed: "size-4",
  accountBtn:
    "flex items-center gap-2.5 rounded-full transition-colors duration-150 hover:bg-gemini-surface-hover motion-reduce:transition-none",
  accountBtnExpanded: "min-w-0 flex-1 p-1 pr-3",
  accountBtnCollapsed: "p-0.5",
  avatarExpanded: "size-8",
  avatarCollapsed: "size-7",
  avatarFallback: "bg-gemini-sidebar text-xs font-semibold text-gemini-text",
  accountText: "min-w-0 text-left",
  accountTitle: "block truncate text-xs font-medium text-gemini-text",
  accountSubtitle: "block truncate text-[11px] text-gemini-text-subtle",
  popover:
    "w-64 gap-1 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-2 shadow-2xl ring-0",
} as const;
