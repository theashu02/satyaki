export const KNOWLEDGE_BASE_CREATE_STYLES = {
  root: "relative grid min-h-0 flex-1 items-start justify-items-stretch overflow-y-auto bg-gemini-bg pt-18 pb-10 min-[960px]:items-center min-[960px]:justify-items-center min-[960px]:pt-0 min-[960px]:pb-14",
  inner:
    "relative mx-7 w-auto min-w-0 max-w-full overflow-hidden min-[960px]:w-177 min-[960px]:overflow-visible",
  header: "flex flex-col items-start gap-4",
  iconWrap: "flex size-7 items-center justify-center text-gemini-text",
  icon: "size-7",
  heading: "m-0 p-0 text-2xl leading-6 font-light tracking-normal text-gemini-text",
  mobileSubmitWrap: "mt-12 min-[960px]:hidden",
  mobileSubmitBtn:
    "flex h-12.5 w-full items-center justify-center gap-2 rounded-full border-0 bg-gemini-kb-accent-btn px-3 text-[14px] font-medium text-gemini-kb-accent-btn-fg shadow-none transition-[background-color,opacity] duration-150 hover:bg-gemini-kb-accent-btn/90 disabled:opacity-50",
  spinner: "size-4 animate-spin",
} as const;

export const KNOWLEDGE_BASE_LIST_STYLES = {
  createLink:
    "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-button-primary px-4 text-sm font-normal whitespace-nowrap text-button-primary-foreground transition-colors hover:bg-button-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
  card: "group min-h-34.5 justify-between gap-3 rounded-[16px] bg-gemini-kb-card py-3.5 text-left ring-0 transition-colors duration-200 hover:bg-gemini-kb-card-hover",
  cardHeader: "gap-2 px-3.5",
  cardIconWrap:
    "flex size-8 items-center justify-center rounded-full bg-gemini-kb-surface text-gemini-text-muted",
  cardIcon: "size-4.5",
  cardAction: "row-span-1",
  deleteBtn:
    "size-7 rounded-full text-gemini-kb-muted opacity-100 transition-[background-color,color,opacity] duration-150 hover:bg-gemini-kb-surface hover:text-gemini-text focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100",
  deleteIcon: "size-3.5",
  cardTitle: "col-span-2 truncate text-[17px] leading-6 font-normal text-gemini-text",
  cardFooter: "justify-between gap-2 px-3.5 pt-0.5 text-[11px] text-gemini-kb-muted",
  cardLabel: "truncate",
  cardDate: "shrink-0",
  root: "gemini-scrollbar relative flex min-h-0 flex-1 flex-col items-center overflow-y-auto bg-gemini-bg px-7 pt-2 pb-14 dark:bg-transparent min-[960px]:pt-3",
  inner: "w-full max-w-5xl",
  header: "flex flex-wrap items-center justify-between gap-4",
  headerLead: "flex items-center gap-3",
  headerIconWrap: "flex size-10 shrink-0 items-center justify-center text-gemini-text",
  headerIcon: "size-10",
  titleWrap: "min-w-0",
  title: "m-0 p-0 text-2xl leading-tight font-medium tracking-normal text-gemini-text",
  count: "mt-0.5 text-[13px] leading-4.25 text-gemini-kb-muted",
  plusIcon: "size-5 shrink-0",
  emptyCard:
    "mt-10 items-center gap-2 rounded-xl border border-dashed border-gemini-border bg-background px-6 py-12 text-center ring-0",
  emptyIconWrap:
    "mb-1 flex size-11 items-center justify-center rounded-full bg-gemini-kb-surface text-gemini-text-muted",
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
