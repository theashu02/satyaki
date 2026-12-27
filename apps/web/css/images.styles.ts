export const IMAGE_SHARED_STYLES = {
  overlayControl:
    "rounded-full bg-[var(--gemini-overlay-btn)] text-white backdrop-blur-md hover:bg-[var(--gemini-overlay-btn-hover)] hover:text-white focus-visible:ring-white/80",
} as const;

export const IMAGE_ACTION_CARD_STYLES = {
  card: "image-carousel-card media-gen-start-card group flex flex-col items-center justify-center overflow-hidden p-6 text-center text-gemini-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent",
  highlightRing: "ring-2 ring-gemini-accent/80",
  shell: "media-gen-start-card-shell",
  body: "relative z-10 flex flex-col items-center",
  iconWrap:
    "mb-3 flex size-11.5 items-center justify-center rounded-full bg-black/8 text-gemini-text transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none dark:bg-white/12",
  title:
    "max-w-44 text-balance text-[19px] font-[470] leading-[1.2] tracking-[-0.02em] text-gemini-text sm:text-[20px] sm:leading-6",
  subtitle: "mt-2 max-w-52 text-[13px] font-normal leading-4.5 text-gemini-text-muted",
} as const;

export const IMAGE_GENERATION_CARD_STYLES = {
  root: "w-full max-w-md space-y-2",
  originRow: "flex flex-wrap items-center gap-1.5",
  originBadge:
    "h-6 border-gemini-border/75 bg-gemini-surface/75 px-2.5 text-[11px] font-normal text-gemini-text-muted",
  frame: "group relative w-full overflow-hidden rounded-3xl",
  frameError: "bg-gemini-surface",
  frameTransparent: "bg-transparent",
  stateWrap: "flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center",
  errorIconWrap:
    "flex size-11 items-center justify-center rounded-full bg-destructive/15 text-destructive",
  errorIcon: "size-5",
  errorTextWrap: "space-y-1",
  errorTitle: "text-sm font-medium text-gemini-text",
  errorDesc: "line-clamp-4 text-xs leading-relaxed text-gemini-text-muted",
  stateBtn: "mt-1 rounded-full px-4 text-xs",
  smallBtn: "rounded-full px-4 text-xs",
  smallIcon: "size-3.5",
  stageBadge:
    "pointer-events-none absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-[11.5px] font-medium text-white/90 backdrop-blur-md",
  stageSpinner: "size-3 animate-spin",
  failedIcon: "size-5 text-gemini-text-subtle",
  failedText: "text-xs text-gemini-text-muted",
  previewBtn:
    "relative block h-full w-full cursor-zoom-in rounded-none p-0 hover:bg-transparent active:translate-y-0",
  imageBase: "object-cover transition-opacity duration-300",
  imageLoaded: "opacity-100",
  imagePending: "opacity-0",
  actionsBar:
    "absolute right-3 top-3 z-10 flex items-center gap-1.5 opacity-95 transition-opacity duration-150 sm:opacity-85 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
  editBtn: "h-8 px-3 text-xs",
  actionIcon: "size-4",
  actionSpinner: "size-4 animate-spin",
  refinedInline: "text-xs leading-relaxed text-gemini-text-muted",
  refinedLabel: "font-medium text-gemini-accent",
  refinedToggle:
    "h-auto px-0 py-0.5 text-xs font-normal text-gemini-text-subtle hover:bg-transparent hover:text-gemini-text",
  refinedSparkle: "size-3.5 text-gemini-accent",
  refinedChevron: "size-3.5 transition-transform duration-150",
  refinedChevronOpen: "rotate-180",
  refinedBody: "mt-1 space-y-1 text-xs leading-relaxed text-gemini-text-muted",
  refinedMeta: "text-[11px] text-gemini-text-subtle",
} as const;

export const IMAGE_HISTORY_DRAWER_STYLES = {
  sheetContent:
    "flex w-[min(92vw,420px)] flex-col border-l border-gemini-border/60 bg-gemini-sidebar p-0 text-gemini-text",
  header: "border-b border-gemini-border/50 px-5 py-4",
  title: "text-base font-medium text-gemini-text",
  description: "text-xs text-gemini-text-muted",
  body: "gemini-scrollbar min-h-0 flex-1 overflow-y-auto p-4",
  grid: "grid grid-cols-2 gap-3",
  skeletonTile: "aspect-square animate-pulse rounded-2xl bg-gemini-surface",
  errorState: "flex flex-col items-center justify-center gap-3 py-12 text-center",
  errorIconWrap:
    "flex size-10 items-center justify-center rounded-full bg-destructive/15 text-destructive",
  errorIcon: "size-5",
  errorText: "max-w-xs text-xs text-gemini-text-muted",
  retryBtn: "rounded-full",
  smallIcon: "size-3.5",
  spinner: "size-3.5 animate-spin",
  emptyState: "flex flex-col items-center justify-center gap-2 py-16 text-center",
  emptyIcon: "size-6 text-gemini-text-subtle",
  emptyTitle: "text-sm font-medium text-gemini-text",
  emptyDesc: "max-w-60 text-xs text-gemini-text-muted",
  card: "group flex flex-col overflow-hidden rounded-2xl border border-gemini-border/50 bg-gemini-surface/60",
  thumbBtn:
    "relative aspect-square w-full overflow-hidden bg-gemini-surface-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gemini-accent",
  thumbImg:
    "object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none",
  cardBody: "flex flex-col gap-2 p-2.5",
  prompt: "line-clamp-2 text-[11.5px] leading-snug text-gemini-text",
  cardFooter: "flex items-center justify-between gap-1",
  reuseBtn:
    "rounded-full px-2 py-1 text-[11px] font-medium text-gemini-accent transition-colors hover:bg-gemini-surface-hover",
  cardActions: "flex items-center gap-0.5",
  downloadBtn: "rounded-full text-gemini-text-muted hover:text-gemini-text",
  deleteBtn: "rounded-full text-gemini-text-muted hover:text-destructive",
} as const;

export const IMAGE_HOME_WELCOME_STYLES = {
  root: "relative flex min-h-0 flex-1 flex-col overflow-hidden bg-gemini-bg",
  composerWrap: "relative z-10 shrink-0 px-3 pt-2 sm:px-6",
  composerInner: "mx-auto max-w-165",
} as const;

export const IMAGE_MESH_BACKDROP_STYLES = {
  backdrop: "image-mesh-backdrop",
  slots: "image-mesh-slots",
  slot: "image-mesh-slot",
  container: "image-mesh-container",
  node1: "image-mesh-node image-mesh-node-1",
  node2: "image-mesh-node image-mesh-node-2",
  node3: "image-mesh-node image-mesh-node-3",
  node4: "image-mesh-node image-mesh-node-4",
  vignette: "image-mesh-vignette",
} as const;

export const IMAGE_PREVIEW_DIALOG_STYLES = {
  content: "w-auto max-w-[92vw] border-0 bg-transparent p-0 shadow-none ring-0 sm:max-w-xl",
  srOnly: "sr-only",
  frame: "relative w-[min(88vw,70dvh)] max-w-xl overflow-hidden rounded-2xl bg-black/90",
  closeBtn: "absolute right-3 top-3 z-10",
  closeIcon: "size-4",
  image: "object-contain",
  actions: "absolute bottom-3 right-3 z-10 flex items-center gap-1.5",
  actionBtn: "h-8 px-3 text-xs",
  actionIcon: "size-3.5",
} as const;

export const IMAGE_TEMPLATE_CARD_STYLES = {
  card: "image-carousel-card group overflow-hidden text-left text-white",
  cardSelected: "ring-1 ring-white/25",
  button:
    "relative block h-full w-full cursor-pointer overflow-hidden rounded-[inherit] bg-linear-to-br text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white",
  accentOverlay: "pointer-events-none absolute inset-0",
  art: "image-template-art object-cover transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover:scale-[1.03] motion-reduce:transition-none",
  topScrim:
    "pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-black/45 via-black/15 to-transparent",
  bottomScrim:
    "pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-black/65 via-black/25 to-transparent",
  creatorRow:
    "absolute left-5 top-5 z-10 flex max-w-[calc(100%-2.5rem)] items-center gap-2.5 sm:left-6 sm:top-6",
  creatorBadge:
    "flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold shadow-sm sm:size-8",
  creatorName: "truncate text-[14px] font-[370] text-white/95 drop-shadow-xs sm:text-[15px]",
  title:
    "absolute inset-x-5 bottom-5 z-10 truncate pr-11 text-[16px] font-[370] leading-snug text-white drop-shadow-xs sm:inset-x-6 sm:bottom-6 sm:text-[17px]",
  shareBtn:
    "image-card-share-btn absolute bottom-4 right-4 z-20 flex size-10 items-center justify-center rounded-full text-white transition-[background-color,transform] duration-150 hover:bg-white/18 active:scale-95 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white",
  shareActive: "pointer-events-auto",
  shareInactive: "pointer-events-none",
  shareIcon: "size-4.5",
} as const;

export const IMAGE_ZERO_STATE_VIEW_STYLES = {
  root: "relative z-10 flex min-h-0 flex-1 flex-col",
  srOnly: "sr-only",
  hiddenInput: "hidden",
  topBar:
    "relative flex w-full shrink-0 items-center justify-center px-12 pb-1 pt-3.5 sm:px-14 sm:pb-1.5 sm:pt-4 md:pl-14",
  menuBtn:
    "absolute left-2.5 top-3 size-9 rounded-full text-gemini-text/80 hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10 md:hidden",
  menuIcon: "size-5",
  tabsGroup:
    "no-scrollbar flex max-w-full items-center gap-0.5 overflow-x-auto px-2 sm:gap-2 sm:px-0 max-sm:mask-[linear-gradient(90deg,transparent_0,#000_12px,#000_calc(100%-24px),transparent_100%)]",
  tabBtn:
    "h-9 shrink-0 rounded-full px-2.5 text-[13.5px] font-[370] whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gemini-accent sm:px-3 sm:text-[15px]",
  tabActive: "text-gemini-text",
  tabIdle: "text-gemini-text/55 hover:text-gemini-text/90",
  historyBtn:
    "absolute right-2.5 top-3 size-9 rounded-full text-gemini-text/70 hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10 sm:right-4",
  historyIcon: "size-4.5",
  stage: "image-carousel-stage group/carousel relative flex min-h-0 flex-1 items-center",
  track: "image-carousel-track no-scrollbar",
  content: "image-carousel-content",
  actionIcon: "size-5.5",
  navArrowBase:
    "absolute z-20 hidden size-9 rounded-full bg-gemini-surface-elevated/85 text-gemini-text opacity-0 shadow-md backdrop-blur-md transition-opacity duration-150 hover:bg-gemini-surface-hover focus-visible:opacity-100 group-hover/carousel:opacity-100 motion-reduce:transition-none lg:inline-flex",
  navArrowPrev: "left-3 md:left-15",
  navArrowNext: "right-3",
  navArrowIcon: "size-4.5",
} as const;

export const MEDIA_GEN_END_CARD_SHADER_STYLES = {
  root: "media-gen-end-card-shader",
  active: "is-active",
  reducedMotion: "is-reduced-motion",
  noRenderer: "is-no-renderer",
  orbit: "media-gen-end-card-orbit",
  canvas: "pointer-events-none absolute inset-0 size-full",
} as const;
