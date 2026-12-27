export const SEARCH_CHATS_DIALOG_STYLES = {
  content:
    "flex h-[min(38rem,85dvh)] w-[calc(100%-1.5rem)] max-w-none flex-col gap-0 overflow-hidden rounded-[40px] p-0 shadow-xl ring-0 sm:h-[min(42rem,84dvh)] sm:max-w-2xl lg:h-[min(44rem,85dvh)] lg:max-w-150 bg-background",
  srHeader: "sr-only",
  searchBar: "flex shrink-0 items-center gap-3 px-5 pt-5 pb-3 sm:px-6 sm:pb-3.5",
  searchIcon: "size-4.5 shrink-0 text-gemini-text-muted",
  searchInput:
    "h-9 flex-1 border-0 bg-transparent px-0 text-[15.5px] text-gemini-text shadow-none placeholder:text-gemini-text-subtle focus-visible:ring-0 dark:bg-transparent",
  closeBtn:
    "shrink-0 rounded-md text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  closeIcon: "size-4.5",
  body: "no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-5 sm:px-4 sm:pb-6",
  sectionLabel: "px-3 pt-1 pb-2 text-xs font-medium text-gemini-text-muted",
  skeletonList: "space-y-1",
  skeletonRow: "flex items-center justify-between gap-4 rounded-xl px-3 py-2.5",
  skeletonLead: "flex min-w-0 flex-1 items-center gap-3.5",
  skeletonIcon: "size-4.5 shrink-0 rounded-sm bg-gemini-surface-hover/80",
  skeletonTitle: "h-4 max-w-full rounded-md bg-gemini-surface-hover/80",
  skeletonTime: "h-3.5 w-12 shrink-0 rounded-md bg-gemini-surface-hover/70",
  skeletonWidths: [
    "w-56",
    "w-44",
    "w-64",
    "w-52",
    "w-48",
    "w-60",
    "w-40",
    "w-52",
  ],
  emptyState: "px-3 py-12 text-center text-sm text-gemini-text-subtle",
  matchList: "space-y-0.5",
  matchLink:
    "flex items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-gemini-text transition-colors hover:bg-gemini-surface-hover",
  matchLead: "flex min-w-0 items-center gap-3.5",
  matchIcon: "size-4.5 shrink-0 text-gemini-text-muted",
  matchTitle: "truncate text-[14.5px] ",
  matchTime: "shrink-0 text-xs text-gemini-text-subtle",
} as const;

export const CONNECTOR_AUTH_FIELDS_STYLES = {
  oauthSection: "space-y-3 pt-1",
  separator: "bg-gemini-border/60",
  helpText: "text-[11.5px] leading-relaxed text-gemini-text-subtle",
  copyBtn: "size-9 shrink-0 rounded-xl border-gemini-border bg-gemini-bg",
  copyIconDone: "size-3.5 text-emerald-500",
  copyIcon: "size-3.5 text-gemini-text-muted",
  alertIcon: "size-4",
  alertDesc: "text-emerald-500",
  credentialsGrid: "grid grid-cols-1 gap-3 sm:grid-cols-2",
} as const;

export const CONNECTOR_FIELD_STYLES = {
  root: "space-y-1.5",
  header: "flex items-center justify-between gap-2",
  label: "text-gemini-text-muted",
  revealBtn:
    "h-5 gap-1 rounded-md px-1.5 text-[11px] text-gemini-text-subtle hover:text-gemini-text",
  revealIcon: "size-3",
  inputRow: "flex items-center gap-1.5",
  input:
    "h-9 rounded-xl border-gemini-border bg-gemini-bg text-gemini-text placeholder:text-gemini-text-subtle focus-visible:border-gemini-accent focus-visible:ring-0",
  inputReadOnly: "bg-gemini-bg/70 text-gemini-text-muted",
  inputMono: "font-mono text-xs",
  inputSans: "text-sm",
  helpText: "text-[11px] leading-relaxed text-gemini-text-subtle",
} as const;

export const CONNECTOR_LIST_ROW_STYLES = {
  connectedRoot:
    "rounded-xl px-2 py-2 transition-colors duration-150 hover:bg-gemini-surface-hover/55 motion-reduce:transition-none",
  connectedMain: "flex items-center gap-3",
  textWrap: "min-w-0 flex-1",
  title: "truncate text-sm font-medium text-gemini-text",
  subtitle: "truncate text-xs text-gemini-text-subtle",
  actions: "flex shrink-0 items-center gap-1.5",
  authBtn: "rounded-full",
  authSpinner: "size-3 animate-spin",
  authIcon: "size-3",
  menuBtn: "rounded-full text-gemini-text-muted hover:text-gemini-text",
  moreIcon: "size-4",
  menuContent:
    "w-44 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1",
  menuItem: "rounded-xl text-xs",
  menuIcon: "size-3.5",
  menuIconSpin: "animate-spin",
  menuSeparator: "my-1 bg-gemini-border/60",
  errorText: "mt-1.5 line-clamp-2 pl-13 text-xs text-destructive",
  toolsWrap:
    "mt-2.5 flex flex-wrap gap-1.5 border-t border-gemini-border/50 pt-2.5",
  toolBadge:
    "border-gemini-border bg-gemini-bg font-mono text-[10.5px] font-normal text-gemini-text-muted",
  unconnectedBtn:
    "h-auto w-full justify-start gap-3 rounded-xl px-2 py-2 text-left font-normal transition-colors duration-150 hover:bg-gemini-surface-hover/70 dark:hover:bg-gemini-surface-hover/70 motion-reduce:transition-none",
  unconnectedTitle: "block truncate text-sm font-medium text-gemini-text",
  unconnectedDesc: "block truncate text-xs text-gemini-text-subtle",
  plusIcon:
    "size-4 shrink-0 text-gemini-text-muted transition-colors duration-150 group-hover/button:text-gemini-text motion-reduce:transition-none",
} as const;

export const CONNECTOR_SECTION_STYLES = {
  root: "space-y-2.5",
  header: "flex items-center justify-between gap-2 px-2",
  titleBtn:
    "h-auto gap-1 rounded-md px-0 py-0 text-sm font-medium text-gemini-text transition-colors hover:bg-transparent hover:text-gemini-accent dark:hover:bg-transparent motion-reduce:transition-none",
  chevronLeft: "size-4 text-gemini-text-muted",
  chevronRight:
    "size-4 text-gemini-text-muted transition-transform duration-150 group-hover/button:translate-x-0.5 motion-reduce:transition-none",
  grid: "grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2",
  skeletonRoot: "space-y-6",
  skeletonSection: "space-y-3",
  skeletonHeading: "ml-2 h-4 w-36 rounded-md bg-gemini-surface",
  skeletonGrid: "grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2",
  skeletonRow: "flex items-center gap-3 px-2 py-2",
  skeletonTile: "size-10 shrink-0 rounded-xl bg-gemini-surface",
  skeletonTextWrap: "min-w-0 flex-1 space-y-1.5",
  skeletonTitle: "h-3.5 w-24 rounded bg-gemini-surface",
  skeletonDesc: "h-3 w-40 rounded bg-gemini-surface/70",
  skeletonPlus: "size-4 shrink-0 rounded bg-gemini-surface",
} as const;

export const CONNECTOR_SETUP_FORM_STYLES = {
  root: "space-y-4",
  header: "flex items-start gap-3",
  backBtn:
    "mt-0.5 shrink-0 rounded-full text-gemini-text-muted hover:text-gemini-text",
  backIcon: "size-4",
  tile: "mt-0.5",
  titleWrap: "min-w-0 flex-1",
  title: "truncate text-sm font-medium text-gemini-text",
  description: "text-xs leading-relaxed text-gemini-text-subtle",
  presetList: "flex flex-wrap gap-1.5",
  presetBtn: "rounded-full text-xs",
  presetBtnSelected:
    "border border-gemini-accent/60 bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active",
  presetBtnIdle:
    "border-gemini-border bg-gemini-bg text-gemini-text-muted hover:text-gemini-text",
  form: "space-y-3 rounded-2xl border border-gemini-border/75 bg-gemini-surface/40 p-4",
  stdioGrid: "grid grid-cols-1 gap-3 sm:grid-cols-3",
  argsField: "sm:col-span-2",
  footer:
    "flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end",
  cancelBtn: "w-full rounded-full text-xs text-gemini-text-muted sm:w-auto",
  submitBtn:
    "w-full rounded-full bg-gemini-accent px-4 text-xs text-gemini-accent-fg hover:bg-gemini-accent/90 sm:w-auto",
  submitSpinner: "mr-1.5 size-3.5 animate-spin",
  submitIcon: "mr-1.5 size-3.5",
} as const;

export const MCP_CONNECTORS_PANEL_STYLES = {
  root: "space-y-5",
  errorAlert: "pr-9",
  alertIcon: "size-4",
  dismissBtn:
    "absolute right-2 top-2 rounded-full text-destructive hover:bg-destructive/15 hover:text-destructive",
  smallIcon: "size-3.5",
  content: "space-y-6",
  searchWrap: "relative px-2",
  searchIcon:
    "pointer-events-none absolute left-5 top-1/2 size-4 -translate-y-1/2 text-gemini-text-subtle",
  searchInput:
    "h-9 rounded-xl border-gemini-border/80 bg-gemini-bg/70 pl-9 pr-8 text-sm text-gemini-text placeholder:text-gemini-text-subtle focus-visible:border-gemini-accent focus-visible:ring-0",
  clearBtn:
    "absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full text-gemini-text-subtle hover:text-gemini-text",
  emptyState: "space-y-2 py-6 text-center",
  emptyText: "text-xs text-gemini-text-subtle",
  resetBtn: "rounded-full text-xs text-gemini-accent",
} as const;
