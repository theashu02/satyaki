export const ASSISTANT_CANVAS_CARD_STYLES = {
  root: "mt-3",
  buttonBase: "h-auto w-full max-w-sm justify-between gap-3 rounded-2xl p-3.5 text-left font-normal",
  buttonSelected: "border-gemini-accent bg-gemini-surface-active/40 hover:bg-gemini-surface-active/50",
  buttonIdle: "border-gemini-border bg-gemini-surface hover:bg-gemini-surface-hover",
  lead: "flex min-w-0 items-center gap-3",
  iconWrap:
    "flex size-10 shrink-0 items-center justify-center rounded-xl bg-gemini-surface-elevated text-gemini-accent",
  icon: "size-5",
  textWrap: "min-w-0",
  title: "truncate text-sm font-medium text-gemini-text",
  subtitle: "text-xs text-gemini-text-subtle",
  badge: "shrink-0 bg-gemini-surface-elevated px-3 py-1 text-xs font-medium text-gemini-text",
} as const;

export const ASSISTANT_ACTIONS_STYLES = {
  root: "mt-2.5 flex items-center gap-0.5 text-gemini-text-muted",
  btn: "rounded-full hover:bg-gemini-surface-hover hover:text-gemini-text",
  btnActive: "text-gemini-accent",
  btnDown: "text-destructive",
  icon: "size-4",
  copiedIcon: "size-4 text-gemini-success",
  menuContent:
    "w-48 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0",
  menuLabel: "px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle",
  menuItem:
    "rounded-xl px-3 py-2 text-[13px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text",
} as const;

export const ASSISTANT_PARTS_STYLES = {
  markdownSkeletonWrap: "space-y-2 py-1",
  markdownSkeletonLine1: "h-4 w-3/4 rounded",
  markdownSkeletonLine2: "h-4 w-1/2 rounded",
  imageSkeleton: "h-72 w-full max-w-md rounded-3xl",
  mcpSkeleton: "mb-3 h-14 w-full rounded-2xl",
  docSkeleton: "mt-3 h-16 w-full max-w-md rounded-md",
} as const;

export const ASSISTANT_ROW_STYLES = {
  article:
    "animate-gemini-enter mx-auto flex w-full max-w-177 min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3.5",
  avatarCol: "flex shrink-0 items-center gap-2 sm:mt-0.5",
  sparkle: "size-5.5 sm:size-6",
  badgeMobile: "h-6 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted sm:hidden",
  bodyCol: "min-w-0 flex-1",
  badgeDesktopWrap: "mb-2 hidden items-center gap-2 sm:flex",
  badgeDesktop: "h-6 gap-1.5 px-2.5 text-xs font-medium tracking-wide text-gemini-text-muted",
  docsWrap: "mt-3 flex flex-col gap-2",
} as const;

export const ASSISTANT_THINKING_STYLES = {
  root: "mb-3",
  trigger:
    "h-auto px-0 py-1 text-xs font-medium text-gemini-text-muted hover:bg-transparent hover:text-gemini-text",
  chevron: "size-3.5 transition-transform",
  chevronOpen: "rotate-180",
  panel:
    "mt-1.5 rounded-2xl border border-gemini-border bg-gemini-surface/70 px-4 py-3 text-[13px] leading-relaxed text-gemini-text-muted",
} as const;

export const SHIMMER_STYLES = {
  root: "satyaki-shimmer",
  sweep: "satyaki-shimmer-sweep",
  highlight: "satyaki-shimmer-highlight",
} as const;

export const DEV_RESULT_CARD_STYLES = {
  card: "rounded-xl border border-gemini-border/55 bg-gemini-surface/35 px-3 py-2.5 transition-colors duration-150 hover:border-gemini-border hover:bg-gemini-surface-hover/45 motion-reduce:transition-none",
  metaRow: "flex flex-wrap items-center gap-1.5 text-[11px] text-gemini-text-muted",
  favicon: "size-4",
  faviconIcon: "size-2.5",
  host: "max-w-36 truncate font-medium",
  kindBadge:
    "h-4.5 rounded-md border-0 bg-gemini-surface px-1.5 font-mono text-[10.5px] font-medium text-gemini-text",
  licenseBadge:
    "h-4.5 rounded-md border-0 bg-gemini-accent/12 px-1.5 text-[10px] font-medium text-gemini-accent",
  titleLink:
    "group mt-1.5 flex items-start justify-between gap-1.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  titleLinkText:
    "line-clamp-2 text-[13.5px] leading-snug font-medium text-gemini-text transition-colors duration-150 group-hover:text-gemini-accent motion-reduce:transition-none",
  externalIcon:
    "mt-0.5 size-3.5 shrink-0 text-gemini-text-subtle opacity-70 transition-opacity duration-150 group-hover:text-gemini-accent group-hover:opacity-100 motion-reduce:transition-none",
  titleText: "mt-1.5 line-clamp-2 text-[13.5px] leading-snug font-medium text-gemini-text",
  previewWrap: "mt-1.5 space-y-1.5",
  previewText: "text-xs leading-relaxed text-gemini-text-muted",
  previewClamp: "line-clamp-3",
  extraPassage: "border-t border-gemini-border/45 pt-1.5",
  passageLink:
    "mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-gemini-text-subtle transition-colors hover:text-gemini-text",
  citationRow: "flex flex-wrap items-center gap-2.5 text-[11px]",
  toggleBtn:
    "cursor-pointer font-medium text-gemini-accent hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
  citationLink:
    "inline-flex items-center gap-1 font-medium text-gemini-text-subtle transition-colors hover:text-gemini-text",
  linkIcon: "size-3 shrink-0",
  list: "flex flex-col gap-2 px-1",
} as const;

export const LIVE_STATUS_STYLES = {
  root: "flex min-w-0 max-w-full items-center gap-2 py-1.5 text-[14px] leading-6 select-none",
  phaseIcon: "size-3.5 shrink-0 text-gemini-text-subtle",
  iconWrap: "satyaki-status-receive inline-flex shrink-0 items-center",
  slot: "satyaki-status-slot min-w-0 flex-1",
  outgoing:
    "satyaki-status-outgoing inline-flex min-w-0 items-baseline gap-1.5 text-gemini-text-subtle/75",
  outgoingLabel: "shrink-0 font-normal",
  outgoingDetail: "min-w-0 truncate text-[13px] text-gemini-text-subtle/60",
  viewportBase: "satyaki-status-viewport min-w-0",
  viewportReveal: "satyaki-status-reveal",
  viewportReceive: "satyaki-status-receive",
  labelRow: "satyaki-status-label inline-flex min-w-0 items-baseline gap-1.5 whitespace-nowrap",
  shimmerLabel: "shrink-0 font-normal",
  detail: "min-w-0 truncate text-[13px] font-normal text-gemini-text-subtle/75",
} as const;

export const MARKDOWN_CODE_BLOCK_STYLES = {
  root: "my-3.5 overflow-hidden rounded-2xl border border-gemini-border/80 bg-[#1e1f20] text-[#e3e3e3] shadow-xs",
  header:
    "flex items-center justify-between border-b border-white/10 bg-[#282a2c]/70 px-4 py-2 text-xs text-[#c4c7c5]",
  lang: "font-mono font-medium lowercase tracking-wide",
  actions: "flex items-center gap-1",
  actionBtn: "rounded-full text-[#c4c7c5] hover:bg-white/10 hover:text-white",
  actionIcon: "size-3.5",
  copiedIcon: "size-3.5 text-emerald-400",
  pre: "gemini-scrollbar overflow-x-auto bg-[#131314] p-4 font-mono text-[13px] leading-6 text-[#e3e3e3]",
} as const;

export const MARKDOWN_CONTENT_STYLES = {
  prose: [
    "min-w-0 max-w-full text-[15px] leading-[1.68] text-gemini-text sm:text-[15.5px]",
    "[&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-gemini-text [&_h3]:first:mt-0",
    "[&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:text-sm [&_h4]:font-semibold [&_h4]:text-gemini-text [&_h4]:first:mt-0",
    "[&_h5]:mt-3 [&_h5]:mb-1 [&_h5]:text-sm [&_h5]:font-medium [&_h5]:text-gemini-text [&_h5]:first:mt-0",
    "[&_h6]:mt-2.5 [&_h6]:mb-1 [&_h6]:text-xs [&_h6]:font-semibold [&_h6]:uppercase [&_h6]:tracking-wide [&_h6]:text-gemini-text-muted [&_h6]:first:mt-0",
    "[&_p]:leading-relaxed [&_p]:wrap-break-word [&_p]:text-gemini-text [&_p]:not-first:mt-3",
    "[&_strong]:font-semibold [&_strong]:text-gemini-text [&_em]:italic [&_del]:line-through [&_del]:text-gemini-text-subtle",
    "[&_blockquote]:my-3 [&_blockquote]:rounded-r-xl [&_blockquote]:border-l-3 [&_blockquote]:border-gemini-accent [&_blockquote]:bg-gemini-surface/75 [&_blockquote]:px-4 [&_blockquote]:py-2.5 [&_blockquote]:text-sm [&_blockquote]:leading-relaxed [&_blockquote]:text-gemini-text-muted dark:[&_blockquote]:bg-gemini-surface/60",
    "[&_hr]:my-4 [&_hr]:border-gemini-border",
    "[&_ul]:my-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6 [&_ul]:text-gemini-text [&_ul_ul]:my-1.5 [&_ul_ol]:my-1.5 [&_ul.contains-task-list]:list-none [&_ul.contains-task-list]:pl-1",
    "[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-6 [&_ol]:text-gemini-text [&_ol_ol]:my-1.5 [&_ol_ul]:my-1.5",
    "[&_li]:pl-1 [&_li]:leading-relaxed [&_li]:text-gemini-text [&_li]:marker:text-gemini-text-subtle [&_li.task-list-item]:list-none",
  ].join(" "),
  tableWrap:
    "gemini-scrollbar my-3 max-w-full overflow-x-auto rounded-2xl border border-gemini-border bg-gemini-surface/40 dark:bg-gemini-surface/25",
  table: [
    "w-full min-w-110 border-collapse text-left text-sm",
    "[&_thead]:border-b [&_thead]:border-gemini-border [&_thead]:bg-gemini-surface dark:[&_thead]:bg-gemini-surface-elevated",
    "[&_tr]:border-b [&_tr]:border-gemini-border/70 [&_tr]:transition-colors [&_tr]:last:border-b-0 [&_tr]:hover:bg-gemini-surface-hover/50",
    "[&_th]:px-4 [&_th]:py-2.5 [&_th]:font-medium [&_th]:text-gemini-text",
    "[&_td]:px-4 [&_td]:py-2.5 [&_td]:text-gemini-text-muted",
  ].join(" "),
  pre: "gemini-scrollbar my-3 overflow-x-auto rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-4 font-mono text-xs leading-6 text-gemini-text dark:bg-gemini-bg",
  h1: "mt-5 mb-2 text-xl font-medium tracking-tight text-gemini-text first:mt-0 sm:text-2xl",
  h2: "mt-5 mb-2 text-lg font-medium tracking-tight text-gemini-text first:mt-0 sm:text-xl",
  link: "text-gemini-accent underline decoration-gemini-accent/40 underline-offset-2 transition-colors hover:decoration-gemini-accent",
  imgBadge: "h-5 border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text-muted",
  imgIcon: "size-3",
  imgLink:
    "my-2 inline-block max-w-full overflow-hidden rounded-xl border border-gemini-border bg-gemini-surface transition-opacity hover:opacity-95",
  img: "h-auto max-h-96 w-auto max-w-full object-contain",
  checkbox: "mr-2 inline-block size-3.5 rounded border-gemini-border align-middle accent-gemini-accent",
  codeBlock: "font-mono text-xs leading-6",
  codeInline:
    "rounded-md border border-gemini-border/70 bg-gemini-surface px-1.5 py-0.5 font-mono text-xs text-gemini-text dark:bg-gemini-surface-elevated",
} as const;

export const MCP_TOOL_CARD_STYLES = {
  root: "mb-3 overflow-hidden rounded-2xl border border-gemini-border bg-gemini-surface/75",
  trigger:
    "group flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-gemini-surface-hover/60",
  headerLead: "flex min-w-0 items-center gap-2.5",
  headerIconWrap:
    "flex size-7 shrink-0 items-center justify-center rounded-xl bg-gemini-surface-elevated text-gemini-accent",
  headerIcon: "size-4",
  headerIconSpin: "animate-spin",
  headerIconError: "text-destructive",
  headerTextWrap: "min-w-0",
  summary: "truncate text-xs font-medium text-gemini-text",
  connectors: "truncate text-[11px] text-gemini-text-muted",
  chevron: "size-4 shrink-0 text-gemini-text-muted transition-transform group-data-panel-open:rotate-180",
  content: "divide-y divide-gemini-border/70 border-t border-gemini-border/70 px-4 py-1.5",
  row: "space-y-1 py-2",
  rowTop: "flex items-center justify-between gap-2",
  rowLead: "flex min-w-0 items-center gap-2",
  providerIconWrap: "text-gemini-text-muted",
  connectorName: "truncate text-xs font-medium text-gemini-text",
  toolBadge: "h-5 px-2 font-mono text-[10.5px] font-normal text-gemini-text-muted",
  statusBase: "inline-flex shrink-0 items-center gap-1 text-[11px]",
  statusCalling: "text-gemini-accent",
  statusCallingIcon: "size-3 animate-spin",
  statusError: "text-destructive",
  statusDone: "text-emerald-500",
  statusIcon: "size-3",
  args: "truncate font-mono text-[11px] text-gemini-text-subtle",
  error: "text-xs text-destructive",
  preview: "line-clamp-2 font-mono text-[11px] text-gemini-text-muted",
} as const;

export const RESEARCH_PAPER_CARD_STYLES = {
  card: "rounded-xl border border-gemini-border/55 bg-gemini-surface/35 px-3 py-2.5 transition-colors duration-150 hover:border-gemini-border hover:bg-gemini-surface-hover/45 motion-reduce:transition-none",
  metaRow: "flex flex-wrap items-center gap-1.5 text-[11px] text-gemini-text-muted",
  favicon: "size-4",
  faviconIcon: "size-2.5",
  idBadge:
    "h-4.5 rounded-md border-0 bg-gemini-surface px-1.5 font-mono text-[10.5px] font-medium text-gemini-text",
  scoreBadge:
    "h-4.5 rounded-md border-0 bg-gemini-accent/12 px-1.5 text-[10px] font-medium tabular-nums text-gemini-accent",
  openLabel: "inline-flex items-center gap-0.5 text-[10.5px] font-medium text-gemini-brand-green",
  openIcon: "size-3 shrink-0",
  date: "ml-auto shrink-0 tabular-nums text-[10.5px] text-gemini-text-subtle",
  titleLink:
    "group mt-1.5 flex items-start justify-between gap-1.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  titleLinkText:
    "line-clamp-2 text-[13.5px] leading-snug font-medium text-gemini-text transition-colors duration-150 group-hover:text-gemini-accent motion-reduce:transition-none",
  externalIcon:
    "mt-0.5 size-3.5 shrink-0 text-gemini-text-subtle opacity-70 transition-opacity duration-150 group-hover:text-gemini-accent group-hover:opacity-100 motion-reduce:transition-none",
  titleText: "mt-1.5 line-clamp-2 text-[13.5px] leading-snug font-medium text-gemini-text",
  authorsRow: "mt-1 flex items-center gap-1.5 text-[11.5px] text-gemini-text-subtle",
  authorsIcon: "size-3 shrink-0 opacity-75",
  authorsText: "truncate",
  abstractWrap: "mt-1.5",
  abstractText: "text-xs leading-relaxed text-gemini-text-muted",
  abstractClamp: "line-clamp-3",
  actionsRow: "mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px]",
  toggleBtn:
    "cursor-pointer font-medium text-gemini-accent hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
  actionLink:
    "inline-flex items-center gap-1 font-medium text-gemini-text-subtle transition-colors hover:text-gemini-text",
  actionIcon: "size-3 shrink-0",
  list: "flex flex-col gap-2 px-1",
} as const;

export const USER_MESSAGE_ROW_STYLES = {
  editWrap: "mx-auto flex w-full max-w-177 justify-end",
  editForm:
    "w-full max-w-[85%] space-y-2 rounded-3xl border border-gemini-border bg-gemini-surface p-3.5 sm:max-w-[78%]",
  editTextarea:
    "resize-none border-0 bg-transparent text-[15px] leading-6 text-gemini-text shadow-none focus-visible:ring-0 dark:bg-transparent",
  editActions: "flex justify-end gap-2",
  cancelBtn: "rounded-full px-3.5 text-xs",
  updateBtn: "rounded-full bg-gemini-accent px-4 text-xs text-gemini-accent-fg hover:bg-gemini-accent/90",
  root: "group mx-auto flex w-full max-w-177 flex-col items-end gap-1.5",
  attachmentsWrap: "flex max-w-[85%] flex-wrap justify-end gap-2 sm:max-w-[72%]",
  attachmentBadge: "h-8 gap-2 border-gemini-border bg-gemini-surface px-3 text-xs font-normal text-gemini-text",
  attachmentThumb: "size-5 rounded object-cover",
  attachmentIcon: "size-3.5 text-gemini-text-muted",
  attachmentName: "max-w-40 truncate",
  attachmentKind:
    "rounded-sm bg-gemini-surface-elevated px-1.5 py-0.5 text-[10px] font-medium uppercase text-gemini-text-subtle",
  bubble:
    "max-w-[86vw] rounded-[28px] bg-gemini-user-bubble px-5 py-3 text-[15.5px] leading-[1.55] text-gemini-text sm:max-w-115 sm:text-[16px]",
  paragraph: "whitespace-pre-wrap wrap-break-word",
  actions:
    "flex items-center gap-0.5 pr-1 opacity-65 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100",
  actionBtn: "size-7 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover",
  copiedIcon: "size-3.5 text-gemini-success",
  actionIcon: "size-3.5",
} as const;

export const WEB_SEARCH_CARD_STYLES = {
  skeletonWrap: "space-y-3 px-2.5 py-2",
  skeletonRow: "space-y-2 py-1",
  skeletonTop: "flex items-center gap-2",
  skeletonAvatar: "size-4.5 rounded-full bg-gemini-surface-hover",
  skeletonHost: "h-3 w-24 rounded bg-gemini-surface-hover",
  skeletonTitle: "h-3.5 w-4/5 rounded bg-gemini-surface-hover",
  skeletonLine1: "h-2.5 w-full rounded bg-gemini-surface-hover/80",
  skeletonLine2: "h-2.5 w-5/6 rounded bg-gemini-surface-hover/70",
  headerLead: "flex min-w-0 items-center gap-2",
  pulseDot: "size-2 shrink-0 animate-pulse rounded-full bg-gemini-accent",
  errorIcon: "size-3.5 shrink-0 text-gemini-brand-red",
  accentIcon: "size-3.5 shrink-0 text-gemini-accent",
  heading:
    "truncate text-[13.5px] font-medium tracking-tight text-gemini-text-muted transition-colors duration-150 group-hover/header:text-gemini-text motion-reduce:transition-none",
  modeBadge:
    "h-4.5 rounded-xl border-0 bg-gemini-surface/75 px-1.5 text-[10.5px] text-gemini-text-subtle tracking-wider",
  stateBadgeBase: "h-4.5 rounded-xl border-0 px-1.5 text-[10.5px] font-medium",
  stateBadgeError: "bg-gemini-brand-red/15 text-gemini-brand-red",
  stateBadgeLoading: "bg-gemini-surface-active text-gemini-surface-active-fg",
  stateBadgeIdle: "bg-gemini-surface text-gemini-text-muted",
  headerTrail: "flex shrink-0 items-center gap-2.5",
  count: "text-[13px] font-medium tabular-nums text-gemini-text-muted",
  chevronBase:
    "size-4 shrink-0 text-gemini-text-subtle transition-transform duration-150 ease-out group-hover/header:text-gemini-text motion-reduce:transition-none",
  chevronOpen: "rotate-90",
  bodyBase: "px-1.5 py-2",
  bodySheet: "flex min-h-0 flex-1 flex-col px-2 py-2.5",
  scrollBase: "gemini-scrollbar overflow-y-auto overflow-x-hidden pr-1",
  scrollSheet: "min-h-0 flex-1",
  scrollPanel: "max-h-[min(64dvh,30rem)]",
  stack: "space-y-2.5",
  errorWrap: "px-2.5",
  errorAlert: "border-gemini-brand-red/35 bg-gemini-brand-red/10 text-gemini-text",
  errorTitle: "text-gemini-text",
  errorDesc: "text-gemini-text-muted",
  cancelledText: "px-2.5 py-1 text-xs text-gemini-text-muted",
  emptyText: "flex items-center gap-2 px-2.5 py-2 text-md text-gemini-text-muted",
  emptyIcon: "size-4 shrink-0 text-gemini-accent",
  answerBox:
    "mx-2 flex items-start gap-2 rounded-lg border border-gemini-border/60 bg-gemini-bg/60 px-3 py-2.5 text-xs leading-relaxed text-gemini-text-muted",
  answerIcon: "mt-0.5 size-3.5 shrink-0 text-gemini-accent",
  sourceList: "flex flex-col gap-0.5",
  metaNote: "px-2.5 pt-1 text-[11px] text-gemini-text-subtle",
  sheetRoot: "flex h-full flex-col text-gemini-text",
  sheetHeader: "flex h-14 shrink-0 items-center justify-between gap-2.5 border-b border-gemini-border/60 px-4",
  sheetHeaderInner: "flex min-w-0 flex-1 items-center justify-between gap-2",
  sheetCloseBtn: "shrink-0 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  sheetCloseIcon: "size-4",
  panelRoot: "flex flex-col",
  triggerBtn:
    "group/header flex h-auto w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-gemini-border bg-gemini-composer px-4 py-2.5 text-left font-normal shadow-xs transition-none hover:bg-gemini-surface-hover/55 active:translate-y-0!",
  staticHeader:
    "flex items-center justify-between gap-3 rounded-xl border border-gemini-border bg-gemini-composer px-4 py-2.5 shadow-xs",
  errorSurface: "border-gemini-brand-red/35 bg-gemini-brand-red/8",
  collapsibleContent: "mt-2",
  card: "gap-0 rounded-2xl border border-gemini-border bg-gemini-composer py-0 text-gemini-text shadow-xs ring-0",
} as const;

export const WEB_SEARCH_SOURCE_STYLES = {
  avatar: "size-4.5 shrink-0 ring-1 ring-gemini-border/70",
  fallback: "bg-gemini-surface text-[10px] font-medium text-gemini-text-muted",
  stack: "flex shrink-0 items-center -space-x-1.5",
  metaRow: "flex items-center gap-2 text-xs text-gemini-text-muted",
  host: "truncate font-medium",
  verifiedIcon: "size-3.5 shrink-0 text-gemini-text-subtle",
  date: "ml-auto shrink-0 text-[11px] text-gemini-text-subtle",
  title:
    "mt-1.5 line-clamp-2 text-[13.5px] leading-snug font-medium text-gemini-text transition-colors duration-150 group-hover:text-gemini-accent motion-reduce:transition-none",
  preview: "mt-1 line-clamp-3 text-xs leading-relaxed text-gemini-text-muted",
  itemLink:
    "group block rounded-xl px-2.5 py-2.5 transition-colors duration-150 hover:bg-gemini-surface-hover/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
  itemStatic: "block rounded-xl px-2.5 py-2.5",
} as const;

export const WEB_SEARCH_PANEL_STYLES = {
  triggerWrap: "mb-2.5",
  triggerHiddenDesktop: "lg:hidden",
  triggerBtn:
    "h-7 gap-2 rounded-full border-gemini-border/80 bg-gemini-composer px-2.5 text-xs font-medium text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
  triggerBtnError:
    "border-gemini-brand-red/40 bg-gemini-brand-red/10 text-gemini-brand-red hover:bg-gemini-brand-red/15",
  icon: "size-3.5 shrink-0",
  accentIcon: "size-3.5 shrink-0 text-gemini-accent",
  panelIcon: "size-3 shrink-0 opacity-70",
  aside: "animate-gemini-panel-in hidden w-76 shrink-0 py-3 pr-4 lg:flex lg:flex-col xl:w-88 xl:pr-6 2xl:w-92",
  sheetContent: "w-full max-w-sm border-gemini-border bg-gemini-composer p-0 text-gemini-text",
  srOnly: "sr-only",
} as const;
