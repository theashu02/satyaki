export const CONVERSATION_ROUTE_STYLES = {
  skeletonRoot: "mx-auto flex min-h-0 w-full max-w-177 flex-1 flex-col gap-4 px-4 py-8 sm:px-6",
  skeletonUser: "ml-auto h-12 w-2/3 rounded-3xl",
  skeletonAssistant: "h-32 w-full rounded-3xl",
} as const;

export const IMAGE_STUDIO_ROUTE_STYLES = {
  fallback: "min-h-0 flex-1 bg-gemini-bg",
} as const;

export const PLUGIN_DETAIL_ROUTE_STYLES = {
  root: "flex min-h-0 flex-1 flex-col",
  breadcrumbWrap: "shrink-0 px-4 pt-2 sm:px-5 sm:pt-3",
  scrollBody: "gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-16 sm:px-5",
  inner: "mx-auto w-full max-w-4xl",
  errorAlert: "mb-4 pr-9",
  alertIcon: "size-4",
  dismissBtn:
    "text-destructive hover:bg-destructive/15 hover:text-destructive absolute top-2 right-2 rounded-full",
  dismissIcon: "size-3.5",
  notFoundCard:
    "border-gemini-border flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-16 text-center",
  notFoundIcon: "text-gemini-text-subtle mb-2 size-5",
  notFoundTitle: "text-gemini-text text-base font-medium",
  notFoundDesc: "text-gemini-text-subtle mt-1 text-sm",
  backLink:
    "bg-button-primary text-button-primary-foreground hover:bg-button-primary/90 mt-5 h-9 rounded-full px-4 text-sm font-normal",
  setupWrap: "pt-2",
} as const;
