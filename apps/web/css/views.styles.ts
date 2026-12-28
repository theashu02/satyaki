import type { McpProviderId } from "@satyaki/types";

export const GEMS_VIEW_STYLES = {
  scroll: "gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8",
  inner: "mx-auto max-w-230 space-y-6",
  header: "flex flex-wrap items-center justify-between gap-4",
  title: "text-2xl font-normal text-gemini-text",
  subtitle: "text-sm text-gemini-text-muted",
  newBtn: "h-10 rounded-full bg-gemini-accent px-5 text-gemini-accent-fg hover:bg-gemini-accent/90",
  plusIcon: "size-4",
  form: "space-y-4 rounded-3xl border border-gemini-border bg-gemini-surface p-5",
  formGrid: "grid gap-4 sm:grid-cols-2",
  label: "mb-1.5 block text-xs font-medium text-gemini-text-muted",
  input: "h-10 rounded-xl border-gemini-border bg-gemini-bg",
  textarea: "rounded-xl border-gemini-border bg-gemini-bg p-3",
  formActions: "flex justify-end gap-2",
  cancelBtn: "rounded-full px-4",
  saveBtn: "rounded-full bg-gemini-accent px-5 text-gemini-accent-fg hover:bg-gemini-accent/90",
  grid: "grid gap-4 sm:grid-cols-2 lg:grid-cols-3",
  card: "flex flex-col justify-between rounded-3xl border border-gemini-border bg-gemini-surface/70 p-5 text-left transition-colors hover:bg-gemini-surface-hover",
  cardIconWrap: "mb-4 flex size-10 items-center justify-center rounded-full text-gemini-on-brand",
  cardIcon: "size-5",
  cardTitle: "text-base font-medium text-gemini-text",
  cardDesc: "mt-1.5 text-[13px] leading-relaxed text-gemini-text-muted",
  cardCta: "mt-4 text-xs font-medium text-gemini-accent",
} as const;

export const LIBRARY_VIEW_STYLES = {
  scroll: "gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8",
  inner: "mx-auto max-w-230 space-y-6",
  header: "flex flex-wrap items-center justify-between gap-3",
  headerLead: "flex items-center gap-3",
  headerIconWrap:
    "flex size-10 items-center justify-center rounded-2xl bg-gemini-surface text-gemini-accent",
  headerIcon: "size-5",
  title: "text-2xl font-normal text-gemini-text",
  subtitle: "text-sm text-gemini-text-muted",
  createImgLink: "h-9 gap-2 rounded-full px-4 text-xs font-medium",
  smallIcon: "size-4",
  emptyBox: "rounded-3xl border border-dashed border-gemini-border p-10 text-center",
  emptyText: "text-sm text-gemini-text-muted",
  scheduledGrid: "grid gap-4 sm:grid-cols-2",
  grid: "grid gap-4 sm:grid-cols-2 lg:grid-cols-3",
  card: "flex flex-col justify-between rounded-3xl border border-gemini-border bg-gemini-surface/70 p-5 text-left transition-colors hover:bg-gemini-surface-hover",
  taskBadge: "bg-gemini-surface-active text-gemini-surface-active-fg",
  tinyIcon: "size-3",
  taskTitle: "mt-3 text-base font-medium text-gemini-text",
  starterText: "text-sm leading-relaxed text-gemini-text",
  cardCta: "mt-4 text-xs font-medium text-gemini-accent",
  artifactTop: "mb-3 flex items-center justify-between",
  artifactIconWrap:
    "flex size-9 items-center justify-center rounded-xl bg-gemini-surface-elevated text-gemini-accent",
  langBadge: "bg-gemini-surface-elevated uppercase text-gemini-text-subtle",
  artifactTitle: "line-clamp-1 text-base font-medium text-gemini-text",
  artifactSource: "mt-1 line-clamp-2 text-xs text-gemini-text-muted",
  visualCard:
    "overflow-hidden rounded-3xl border border-gemini-border bg-gemini-surface/70 text-left transition-colors hover:bg-gemini-surface-hover",
  visualImageWrap: "relative h-36 w-full bg-gemini-surface-elevated",
  visualImage: "object-cover",
  visualBody: "p-4",
  visualTitle: "line-clamp-1 text-sm font-medium text-gemini-text",
  visualPrompt: "mt-1 line-clamp-2 text-xs text-gemini-text-muted",
} as const;

export const PLUGINS_VIEW_STYLES = {
  root: "flex min-h-0 flex-1 flex-col",
  breadcrumbWrap: "shrink-0 px-4 pt-2 sm:px-5 sm:pt-3",
  scrollBase: "gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-16 sm:px-5",
  scrollTopPad: "pt-2 sm:pt-3",
  inner: "mx-auto w-full max-w-4xl",
  errorAlert: "mb-4 pr-9",
  alertIcon: "size-4",
  dismissBtn:
    "text-destructive hover:bg-destructive/15 hover:text-destructive absolute top-2 right-2 rounded-full",
  dismissIcon: "size-3.5",
  setupWrap: "pt-2",
  emptyText: "text-gemini-text-subtle py-16 text-center text-sm",
  emptyMineText: "text-gemini-text-subtle py-12 text-center text-sm",
  gridTop: "-mx-2 grid grid-cols-1 gap-x-6 gap-y-1 pt-4 sm:grid-cols-2",
  grid: "-mx-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2",
  skillLink:
    "hover:bg-gemini-surface-hover focus-visible:ring-ring/60 flex min-h-16 items-center gap-3 rounded-2xl p-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none",
  skillTextWrap: "min-w-0 flex-1",
  skillName: "text-gemini-text block truncate text-[15px] leading-6 font-medium",
  skillDesc: "text-gemini-text-subtle block truncate text-[13.5px] leading-[1.45]",
  sectionSpaced: "space-y-4 pt-3",
  sectionMine: "space-y-4 pt-5",
  sectionsList: "space-y-8 pt-5",
  sectionGroup: "space-y-3",
  sectionHeading: "text-gemini-text text-[18px] leading-6 font-medium",
  sectionBtn:
    "group text-gemini-text hover:text-gemini-text/80 focus-visible:ring-ring/60 -mx-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[18px] leading-6 font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
  sectionChevron:
    "text-gemini-text-subtle size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none",
} as const;

export const CONNECT_PLUGIN_BUTTON_STYLES = {
  menuContent:
    "w-64 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1.5 shadow-xl ring-0",
  menuItem:
    "items-start gap-2.5 rounded-xl px-3 py-2 text-gemini-text focus:bg-gemini-surface-hover",
  menuIcon: "mt-0.5 size-4 text-gemini-text-muted",
  menuIconSpin: "mt-0.5 size-4 animate-spin text-gemini-text-muted",
  menuTextWrap: "min-w-0",
  menuTitle: "block text-sm font-medium leading-tight",
  menuDesc: "mt-0.5 block text-xs text-gemini-text-subtle",
  iconSpinner: "size-4 animate-spin",
  plusIcon: "size-5 stroke-[1.75]",
  pillSpinner: "size-3.5 animate-spin",
  triggerIcon:
    "relative z-10 size-9 shrink-0 rounded-full text-gemini-text-muted transition-colors duration-150 hover:bg-gemini-surface-hover hover:text-gemini-text motion-reduce:transition-none",
  triggerPill:
    "h-9 gap-1.5 rounded-full bg-button-primary px-4 text-sm font-normal text-button-primary-foreground hover:bg-button-primary/90",
} as const;

export const PLUGIN_CARD_STYLES = {
  tones: {
    database: "bg-gemini-brand-blue/14 text-gemini-brand-blue border-gemini-brand-blue/20",
    notion: "bg-gemini-surface-elevated text-gemini-text border-gemini-border",
    linear: "bg-gemini-brand-purple/14 text-gemini-brand-purple border-gemini-brand-purple/20",
    slack: "bg-gemini-brand-rose/14 text-gemini-brand-rose border-gemini-brand-rose/20",
    figma: "bg-gemini-brand-cyan/14 text-gemini-brand-cyan border-gemini-brand-cyan/20",
    github: "bg-gemini-surface-elevated text-gemini-text border-gemini-border",
    firecrawl: "bg-gemini-brand-yellow/14 text-gemini-brand-yellow border-gemini-brand-yellow/25",
    himalayas: "bg-gemini-brand-blue/14 text-gemini-brand-blue border-gemini-brand-blue/20",
    ashby: "bg-gemini-brand-purple/14 text-gemini-brand-purple border-gemini-brand-purple/20",
    vercel: "bg-gemini-surface-elevated text-gemini-text border-gemini-border",
    custom: "bg-gemini-brand-green/14 text-gemini-brand-green border-gemini-brand-green/20",
  } satisfies Record<McpProviderId, string>,
  squircle: "relative flex shrink-0 items-center justify-center border",
  sizeSm: "size-8 rounded-md",
  sizeMd: "size-9 rounded-[8px]",
  sizeLg: "size-14 rounded-xl",
  iconSm: "size-4",
  iconMd: "size-4.5",
  iconLg: "size-7",
  statusDot: "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-gemini-bg",
  row: "group relative flex min-h-16 items-center gap-3 rounded-2xl p-2 transition-colors duration-150 hover:bg-gemini-surface-hover focus-within:bg-gemini-surface-hover motion-reduce:transition-none",
  overlay:
    "absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
  noPointer: "pointer-events-none",
  textWrap: "pointer-events-none min-w-0 flex-1",
  title: "truncate text-[16px] font-medium leading-6 text-gemini-text",
  subtitle: "truncate text-[14px] font-normal leading-[1.45] text-gemini-text-subtle",
  manageLink:
    "relative z-10 size-9 shrink-0 rounded-full text-gemini-text hover:bg-gemini-surface-hover",
  checkIcon: "size-4.5 text-emerald-500",
} as const;

export const PLUGIN_DETAIL_VIEW_STYLES = {
  root: "space-y-8 pb-8 pt-2",
  header: "flex flex-wrap items-start justify-between gap-4",
  lead: "flex min-w-0 items-center gap-3.5",
  titleWrap: "min-w-0",
  title: "truncate text-[20px] font-medium leading-tight text-gemini-text",
  subtitle: "mt-1 truncate text-sm text-gemini-text-subtle",
  actions: "flex shrink-0 items-center gap-2",
  moreBtn:
    "size-9 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  moreIcon: "size-4.5",
  menuContent:
    "w-48 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1.5 shadow-xl ring-0",
  menuItem: "gap-2 rounded-xl px-3 py-2 text-sm text-gemini-text",
  menuItemDestructive: "gap-2 rounded-xl px-3 py-2 text-sm",
  menuIcon: "size-4",
  menuIconMuted: "size-4 text-gemini-text-muted",
  menuIconSpin: "animate-spin",
  menuSeparator: "my-1 bg-gemini-border/60",
  showcase:
    "relative overflow-hidden rounded-2xl border border-gemini-border/70 p-6 sm:px-14 sm:py-8",
  promptsList: "mx-auto flex max-w-lg flex-col gap-3",
  promptBtn:
    "group flex w-full items-center justify-between gap-3 rounded-xl border border-gemini-border/70 bg-gemini-bg/85 px-4 py-3 text-left text-sm leading-snug text-gemini-text backdrop-blur-md transition-colors duration-150 hover:bg-gemini-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none",
  promptTextWrap: "min-w-0 flex-1",
  promptProvider:
    "mr-1.5 inline-flex items-center gap-1 align-middle font-medium leading-none text-gemini-accent",
  promptProviderIcon: "size-3.5 shrink-0",
  promptText: "align-middle text-gemini-text",
  promptArrowWrap:
    "flex size-7 shrink-0 items-center justify-center rounded-full bg-gemini-surface text-gemini-text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-gemini-text motion-reduce:transition-none",
  smallIcon: "size-3.5",
  overview: "space-y-3 text-[15px] leading-relaxed text-gemini-text-muted",
  section: "space-y-3",
  sectionHeader: "flex items-baseline gap-2",
  sectionTitle: "text-[18px] font-medium leading-6 text-gemini-text",
  sectionCount: "text-sm text-gemini-text-subtle",
  itemList: "space-y-1",
  itemRow:
    "flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-gemini-surface-hover",
  itemTile: "mt-0.5",
  itemTextWrap: "min-w-0 flex-1",
  itemName: "truncate text-sm font-medium text-gemini-text",
  itemNameMono: "truncate font-mono text-sm font-medium text-gemini-text",
  itemDesc: "mt-0.5 line-clamp-2 text-sm text-gemini-text-subtle",
  infoHeading:
    "border-b border-gemini-border/70 pb-3 text-[18px] font-medium leading-6 text-gemini-text",
  infoList: "space-y-3 text-sm",
  infoRow: "grid grid-cols-[140px_1fr] items-center gap-4",
  infoTerm: "text-gemini-text-subtle",
  infoValue: "text-gemini-text",
  infoValueMono: "font-mono text-xs text-gemini-text",
  infoLink: "inline-flex items-center gap-1 text-gemini-text hover:text-gemini-accent",
  disclaimer:
    "border-t border-gemini-border/60 pt-4 text-xs leading-relaxed text-gemini-text-subtle",
} as const;

export const PLUGINS_DIALOGS_STYLES = {
  content: "rounded-3xl border border-gemini-border/80 bg-gemini-surface-elevated sm:max-w-md",
  title: "text-base font-medium text-gemini-text",
  description: "text-sm text-gemini-text-subtle",
  form: "space-y-4 pt-1",
  field: "space-y-1.5",
  label: "text-xs font-medium text-gemini-text-muted",
  input: "h-9 rounded-xl border-gemini-border bg-gemini-bg text-sm text-gemini-text",
  inputMono: "h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs text-gemini-text",
  textarea: "rounded-xl border-gemini-border bg-gemini-bg text-sm text-gemini-text",
  footerBetween: "flex flex-wrap items-center justify-between gap-2 pt-2",
  footerEnd: "flex justify-end gap-2 pt-1",
  actionGroup: "flex items-center gap-2",
  linkBtn: "rounded-full text-xs text-gemini-text-muted hover:text-gemini-text",
  cancelBtn: "rounded-full text-xs",
  submitBtn:
    "rounded-full bg-button-primary px-4 text-xs text-button-primary-foreground hover:bg-button-primary/90",
  dropzone:
    "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-gemini-border bg-gemini-bg/60 px-6 py-8 text-center transition-colors hover:bg-gemini-surface-hover",
  uploadIcon: "size-5 text-gemini-text-subtle",
  fileTitle: "text-sm font-medium text-gemini-text",
  fileHint: "text-xs text-gemini-text-subtle",
  hiddenInput: "hidden",
} as const;

export const PLUGINS_LOADING_STYLES = {
  dirRoot: "space-y-8 pt-2",
  dirSection: "space-y-4",
  dirHeading: "bg-gemini-surface-hover h-5 w-32 rounded-md",
  dirGrid: "grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2",
  dirRow: "flex items-center gap-3 py-2",
  dirTile: "bg-gemini-surface-hover size-9 shrink-0 rounded-[8px]",
  dirTextWrap: "min-w-0 flex-1 space-y-1.5",
  dirTitle: "bg-gemini-surface-hover h-4 w-28 max-w-full rounded",
  dirSubtitle: "bg-gemini-surface-hover/70 h-3.5 w-44 max-w-full rounded",
  dirAction: "bg-gemini-surface-hover/60 size-6 shrink-0 rounded-full",
  detailRoot: "space-y-6 pt-2",
  detailHeader: "flex flex-wrap items-center justify-between gap-4",
  detailLead: "flex min-w-0 items-center gap-3.5",
  detailTile: "bg-gemini-surface-hover size-14 shrink-0 rounded-xl",
  detailTextWrap: "min-w-0 space-y-2",
  detailTitle: "bg-gemini-surface-hover h-5 w-36 max-w-full rounded",
  detailSubtitle: "bg-gemini-surface-hover/70 h-4 w-56 max-w-full rounded",
  detailBtn: "bg-gemini-surface-hover h-9 w-28 rounded-full",
  detailHero: "bg-gemini-surface-hover/60 h-56 w-full rounded-2xl",
  setupRoot: "space-y-4",
  setupTitle: "h-10 w-48 max-w-full rounded-xl",
  setupField: "h-16 w-full rounded-xl",
  setupBtn: "h-9 w-32 rounded-full",
  dialogStatus:
    "bg-gemini-surface-elevated text-gemini-text fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm shadow-lg",
} as const;

export const PLUGINS_MANAGE_VIEW_STYLES = {
  root: "space-y-4 pt-2",
  header: "flex items-center justify-between gap-3 px-2",
  title: "text-[18px] font-medium leading-6 text-gemini-text",
  subtitle: "mt-0.5 text-sm text-gemini-text-subtle",
  emptyCard:
    "flex flex-col items-center justify-center rounded-2xl border border-dashed border-gemini-border px-6 py-12 text-center",
  emptyIcon: "mb-2 size-5 text-gemini-text-subtle",
  emptyTitle: "text-sm font-medium text-gemini-text",
  emptyDesc: "mt-1 max-w-sm text-sm text-gemini-text-subtle",
  browseBtn:
    "mt-4 h-9 rounded-full bg-button-primary px-4 text-sm font-normal text-button-primary-foreground hover:bg-button-primary/90",
  grid: "grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2",
} as const;

export const PLUGINS_TOOLBAR_STYLES = {
  breadcrumbNav: "mb-3 flex flex-wrap items-center gap-1 text-sm text-gemini-text-subtle",
  crumbItem: "inline-flex items-center gap-1",
  crumbChevron: "size-3.5 opacity-60",
  crumbLink:
    "rounded-md px-1 py-0.5 transition-colors hover:bg-gemini-surface-hover hover:text-gemini-text",
  crumbBtn:
    "h-auto rounded-md px-1 py-0.5 text-sm font-normal text-gemini-text-subtle transition-colors hover:bg-gemini-surface-hover hover:text-gemini-text",
  crumbText: "px-1 py-0.5",
  crumbActive: "font-medium text-gemini-text",
  headerRow: "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-3",
  headerTitle:
    "flex h-9 items-center text-[24px] font-medium leading-[1.2] tracking-[-0.015em] text-gemini-text",
  headerActions: "flex w-full items-center gap-3 sm:w-auto",
  searchBox:
    "relative flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full border border-gemini-border bg-transparent px-3 transition-colors focus-within:border-gemini-outline sm:w-60 sm:flex-none",
  searchIcon: "size-4 shrink-0 text-gemini-text-subtle",
  searchInput:
    "h-full w-full min-w-0 rounded-none border-0 bg-transparent px-0 py-0 text-sm leading-5 text-gemini-text shadow-none placeholder:text-gemini-text-subtle focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent md:text-sm [&::-webkit-search-cancel-button]:hidden",
  clearBtn:
    "size-5 shrink-0 rounded-full bg-gemini-text-subtle/25 p-0 text-gemini-text transition-colors hover:bg-gemini-text-subtle/40 hover:text-gemini-text dark:hover:bg-gemini-text-subtle/40",
  clearIcon: "size-3",
  addBtn:
    "h-9 shrink-0 gap-1 rounded-full bg-button-primary pl-3 pr-2 text-sm font-normal text-button-primary-foreground hover:bg-button-primary/90",
  addChevron: "size-4 opacity-80",
  addMenu:
    "w-56 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1.5 shadow-xl ring-0",
  addMenuItem:
    "gap-2.5 rounded-xl px-3 py-2 text-sm text-gemini-text focus:bg-gemini-surface-hover",
  addMenuIcon: "size-4 text-gemini-text-muted",
  toolbarRow: "flex items-center justify-between gap-4 pb-2",
  tabList: "h-9 gap-1 rounded-full bg-transparent p-0",
  tabTrigger:
    "h-9 flex-none rounded-full border-0 px-4 text-sm font-medium text-gemini-text-muted transition-colors duration-150 hover:text-gemini-text focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none data-active:bg-gemini-surface-hover data-active:text-gemini-text data-active:shadow-none dark:text-gemini-text-muted dark:hover:text-gemini-text dark:data-active:border-transparent dark:data-active:bg-gemini-surface-hover dark:data-active:text-gemini-text motion-reduce:transition-none",
  toolbarRight: "flex items-center gap-1.5",
  manageBtn:
    "h-9 gap-1 rounded-full px-3 text-sm font-normal text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text",
  manageIcon: "size-3.5",
  divider: "h-4 w-px self-center bg-gemini-border",
  filterBtn:
    "relative size-9 rounded-full text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text",
  filterIcon: "size-4",
  filterDot: "absolute right-2 top-2 size-1.5 rounded-full bg-gemini-accent",
  filterMenu:
    "w-44 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1.5 shadow-xl ring-0",
  filterItem: "rounded-xl px-3 py-2 text-sm text-gemini-text focus:bg-gemini-surface-hover",
} as const;
