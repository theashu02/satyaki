export const KNOWLEDGE_BASE_CREATE_STYLES = {
  root: "relative flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto bg-gemini-bg px-7 pt-18 pb-10 min-[960px]:justify-center min-[960px]:px-[max(1.75rem,calc((100%-44.25rem)/2))] min-[960px]:pt-0 min-[960px]:pb-14",
  icon: "size-7 shrink-0 text-gemini-text",
  heading: "mt-4 p-0 text-2xl leading-6 font-light tracking-normal text-gemini-text",
  mobileSubmitBtn:
    "mt-12 flex h-12.5 w-full items-center justify-center gap-2 rounded-full border-0 px-3 text-lg font-light shadow-none transition-[background-color,opacity] duration-150 disabled:opacity-50 min-[960px]:hidden",
  spinner: "size-4 animate-spin",
} as const;

export const KNOWLEDGE_BASE_LIST_STYLES = {
  createLink:
    "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-button-primary px-4 text-sm font-normal whitespace-nowrap text-button-primary-foreground transition-colors hover:bg-button-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
  card: "group gap-0 rounded-xl border border-gemini-border/70 bg-gemini-kb-card py-3 text-left ring-0 transition-colors duration-150 hover:bg-gemini-kb-card-hover",
  cardHeader: "flex items-center gap-3 px-3.5",
  cardIconWrap:
    "flex size-10 shrink-0 items-center justify-center rounded-xl bg-gemini-kb-surface text-gemini-text-muted",
  cardIcon: "size-6",
  cardBody: "flex min-w-0 flex-1 flex-col gap-0.5",
  cardTitle: "truncate text-lg leading-tight font-medium text-gemini-text",
  cardMeta: "truncate text-sm leading-snug text-gemini-kb-muted",
  cardAction: "shrink-0 self-center",
  deleteBtn:
    "size-10 rounded-md text-gemini-kb-muted opacity-100 transition-[background-color,color,opacity] duration-150 hover:bg-gemini-kb-surface hover:text-gemini-text focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100",
  deleteIcon: "size-5",
  root: "gemini-scrollbar relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-gemini-bg px-[max(1.75rem,calc((100%-64rem)/2))] pt-2 pb-14 dark:bg-transparent min-[960px]:pt-3",
  header: "flex flex-wrap items-center gap-x-3 gap-y-4",
  headerIcon: "size-10 shrink-0 text-gemini-text",
  titleWrap: "min-w-40 flex-1",
  title: "m-0 p-0 text-2xl leading-tight font-medium tracking-normal text-gemini-text",
  count: "mt-0.5 text-[13px] leading-4.25 text-gemini-kb-muted",
  plusIcon: "size-5 shrink-0",
  emptyCard:
    "mt-10 items-center gap-2 rounded-xl border border-dashed border-gemini-border bg-background px-6 py-12 text-center ring-0",
  emptyIcon: "size-10",
  emptyTitle: "text-lg font-light leading-6 text-gemini-text",
  emptyDesc: "max-w-sm text-sm leading-relaxed text-gemini-kb-muted",
  grid: "mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 min-[960px]:grid-cols-3",
} as const;

export const KNOWLEDGE_BASE_NAME_FORM_STYLES = {
  form: "relative flex max-w-full flex-row items-center gap-2 pt-1",
  sizer:
    "inline-grid max-w-full min-w-0 flex-1 items-center after:invisible after:col-start-1 after:row-start-1 after:min-h-11 after:max-w-full after:overflow-hidden after:pr-1 after:text-[36px] after:leading-11 after:font-light after:whitespace-pre after:content-[attr(data-sizer)] min-[960px]:flex-initial min-[960px]:min-w-100",
  input:
    "col-start-1 row-start-1 block h-13 w-full min-w-0 rounded-none border-0 bg-transparent p-0 text-[36px] leading-11 font-light text-gemini-text shadow-none caret-[#0b57d0] outline-none placeholder:text-black/40 focus-visible:border-0 focus-visible:ring-0 disabled:opacity-60 md:text-[36px] dark:bg-transparent dark:caret-[#a8c7fa] dark:placeholder:text-[#e3e3e3]/40",
  submitBtn:
    "hidden size-9 shrink-0 rounded-full border-0 bg-gemini-kb-accent-btn p-0 text-gemini-kb-accent-btn-fg shadow-none transition-[background-color,opacity,transform] duration-150 hover:bg-gemini-kb-accent-btn/90 disabled:opacity-60 motion-reduce:transition-none animate-in fade-in-0 zoom-in-75 min-[960px]:inline-flex",
  spinner: "size-4.5 animate-spin",
  arrowIcon: "size-5",
} as const;

export const KNOWLEDGE_BASE_UPLOAD_MODAL_STYLES = {
  content: "gap-5 border border-gemini-border/80 bg-gemini-bg text-gemini-text ring-0 sm:max-w-lg",
  title: "text-lg font-medium text-gemini-text",
  description: "text-sm leading-relaxed text-gemini-kb-muted",
  dropzone:
    "flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-gemini-border bg-gemini-kb-surface/50 px-5 py-8 text-center transition-colors hover:border-gemini-text/40 hover:bg-gemini-kb-surface",
  dropzoneActive: "border-button-primary bg-gemini-kb-surface",
  dropzoneDisabled: "pointer-events-none opacity-60",
  dropzoneIcon: "size-7 text-gemini-kb-muted",
  dropzoneLabel: "text-sm font-medium text-gemini-text",
  dropzoneHint: "text-xs text-gemini-kb-muted",
  hiddenInput: "sr-only",
  fileList: "flex max-h-44 flex-col gap-2 overflow-y-auto",
  fileRow:
    "flex items-center gap-2.5 rounded-lg border border-gemini-border/70 bg-gemini-kb-card px-3 py-2 text-sm",
  fileIcon: "size-4 shrink-0 text-gemini-kb-muted",
  fileMeta: "min-w-0 flex-1",
  fileName: "truncate font-medium text-gemini-text",
  fileSize: "text-xs text-gemini-kb-muted",
  removeBtn: "size-7 shrink-0 text-gemini-kb-muted hover:text-gemini-text",
  error:
    "rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive",
  footer: "sm:justify-end",
  uploadBtn:
    "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-button-primary px-5 text-sm font-medium text-button-primary-foreground hover:bg-button-primary/90 disabled:opacity-50",
  spinner: "size-4 animate-spin",
} as const;
