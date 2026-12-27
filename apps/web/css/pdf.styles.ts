export const DOCUMENT_ARTIFACT_CARD_STYLES = {
  root: "flex w-full max-w-md items-center justify-between gap-2 rounded-md border p-2.5 transition-colors",
  rootSelected: "border-gemini-outline bg-gemini-surface-hover",
  rootIdle: "border-gemini-border bg-gemini-surface hover:bg-gemini-surface-hover/80",
  mainBtn: "flex min-w-0 flex-1 items-center gap-2.5 text-left",
  iconWrap:
    "flex size-9 shrink-0 items-center justify-center rounded-md bg-gemini-surface-elevated text-gemini-text",
  icon: "size-4",
  textWrap: "min-w-0 flex-1",
  titleRow: "flex items-center gap-1.5",
  title: "truncate text-sm font-medium text-gemini-text",
  versionBadge: "h-5 shrink-0 rounded-md px-1.5 text-[11px] font-medium tabular-nums",
  metaRow: "mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-gemini-text-subtle",
  statusPill: "rounded-sm bg-gemini-surface-elevated px-1.5 py-0.5 text-[11px] text-gemini-text-muted",
  templateText: "truncate text-[11px]",
  downloadLink:
    "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-gemini-text-muted transition-colors hover:bg-gemini-surface-elevated hover:text-gemini-text",
} as const;

export const DOCUMENT_ATTACHMENT_CHIP_STYLES = {
  badge:
    "h-7 max-w-64 gap-1.5 rounded-md border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text",
  kindIcon: "size-3.5 shrink-0 text-gemini-text-muted",
  statusUploading: "size-3.5 shrink-0 animate-spin text-gemini-text-muted",
  statusError: "size-3.5 shrink-0 text-destructive",
  statusReady: "size-3.5 shrink-0 text-gemini-success",
  name: "truncate",
  pill: "shrink-0 rounded-sm bg-gemini-surface-elevated px-1 py-0.5 text-[10px] font-medium text-gemini-text-subtle",
  removeBtn:
    "shrink-0 rounded-sm p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text",
  removeIcon: "size-3",
} as const;

export const DOCUMENT_LATEX_VIEWER_STYLES = {
  skeletonRoot: "flex h-full flex-col gap-3 p-4",
  skeletonHeader: "h-8 w-full rounded-md",
  skeletonBody: "h-full w-full rounded-md",
  errorRoot: "flex h-full items-center justify-center p-6",
  errorCard: "max-w-sm rounded-md border border-gemini-border bg-gemini-surface p-5 text-center",
  errorTitle: "text-sm font-medium text-gemini-text",
  errorMessage: "mt-2 text-xs text-gemini-text-muted",
  root: "flex h-full min-h-0 flex-col bg-gemini-bg",
  header:
    "flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gemini-border bg-gemini-surface/50 px-3.5 py-2",
  metaRow: "flex items-center gap-2",
  fileName: "font-mono text-xs text-gemini-text-muted",
  warningsBadge: "h-5 rounded-md border-gemini-border px-1.5 text-[10px] text-gemini-text-subtle",
  copyBtn: "h-7 gap-1.5 rounded-md px-2.5 text-xs",
  copyIcon: "size-3",
  copyIconDone: "size-3 text-gemini-success",
  sourceWrap: "min-h-0 flex-1 bg-gemini-surface/30",
  textarea:
    "gemini-scrollbar h-full w-full resize-none rounded-none border-0 bg-transparent p-4 font-mono text-xs leading-6 text-gemini-text shadow-none focus-visible:ring-0 dark:bg-transparent",
} as const;

export const DOCUMENT_PDF_PANEL_STYLES = {
  skeletonWrap: "flex h-full w-full items-center justify-center p-6",
  skeletonBox: "h-130 w-full max-w-lg rounded-md",
  root: "flex h-full min-h-0 flex-col bg-gemini-bg text-gemini-text",
  toolbar: "border-gemini-border bg-gemini-bg",
  body: "min-h-0 flex-1 overflow-hidden",
  stateRoot: "flex h-full items-center justify-center p-6",
  stateCard:
    "flex max-w-sm flex-col items-center gap-3 rounded-md border border-gemini-border bg-gemini-surface p-5 text-center",
  stateIcon: "size-5 text-destructive",
  stateTextWrap: "space-y-1",
  stateTitle: "text-sm font-medium text-gemini-text",
  stateDesc: "text-xs text-gemini-text-muted",
  stateBtn: "rounded-md",
  sheetContent: "h-dvh w-full max-w-full border-0 p-0 sm:max-w-full",
  srOnly: "sr-only",
} as const;

export const PDF_DOCUMENT_CANVAS_STYLES = {
  loadingWrap: "mx-auto flex max-w-lg flex-col gap-4",
  loadingSkeleton: "h-155 w-full rounded-xl",
  scrollContainer: "no-scrollbar h-full w-full overflow-auto bg-gemini-surface/50 p-3",
  errorCard:
    "mx-auto mt-10 flex max-w-sm flex-col items-center gap-2 rounded-2xl border border-gemini-border bg-gemini-surface p-6 text-center",
  errorIcon: "size-6 text-destructive",
  errorTitle: "text-sm font-medium text-gemini-text",
  errorMessage: "text-xs text-gemini-text-muted",
  document: "flex flex-col items-center gap-4",
} as const;

export const PDF_PAGE_SLOT_STYLES = {
  slot: "relative mx-auto flex justify-center overflow-hidden rounded-lg border border-gemini-border bg-white shadow-sm",
  loadingSkeleton: "w-full rounded-none",
  placeholder: "flex w-full items-center justify-center text-xs text-gemini-text-subtle",
} as const;
