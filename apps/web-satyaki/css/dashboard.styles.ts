export const DASHBOARD_LAYOUT_STYLES = {
  root: "flex min-h-dvh flex-1 flex-col bg-background",
  header: "border-b border-gemini-border bg-gemini-sidebar/90 backdrop-blur-sm",
  headerInner: "mx-auto flex h-14 w-full max-w-4xl items-center justify-between px-4 sm:px-6",
  brandLink:
    "inline-flex items-center gap-2 font-medium tracking-tight text-gemini-text transition-opacity hover:opacity-85",
  brandIcon: "size-4 text-gemini-brand-blue",
  headerActions: "flex items-center gap-3",
  userEmail: "hidden text-xs text-gemini-text-muted sm:inline",
  main: "mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-6",
  fallbackRoot: "flex min-h-dvh flex-1 items-center justify-center bg-background px-4",
  fallbackSkeleton: "h-44 w-full max-w-md rounded-2xl",
} as const;

export const DASHBOARD_PAGE_STYLES = {
  card: "animate-gemini-enter gap-6 border-0 bg-card py-6 shadow-gemini-composer ring-1 ring-gemini-border",
  cardHeader: "px-6 sm:px-8",
  profileRow: "flex flex-col gap-4 sm:flex-row sm:items-center",
  avatar: "size-14",
  avatarFallback: "bg-gemini-surface text-base font-medium text-gemini-text",
  identityWrap: "min-w-0 flex-1",
  badge: "gap-1.5 bg-gemini-surface text-gemini-text-muted",
  badgeIcon: "size-3.5 text-gemini-success",
  userName:
    "mt-2 truncate font-heading text-xl font-medium tracking-tight text-gemini-text sm:text-2xl",
  userEmail: "truncate text-sm text-gemini-text-muted",
  separatorWrap: "px-6 sm:px-8",
  separator: "bg-gemini-border",
  cardContent: "px-6 sm:px-8",
  detailsGrid: "grid gap-3 text-sm sm:grid-cols-2",
  detailTile: "rounded-xl bg-gemini-surface px-4 py-3",
  detailLabel: "text-xs font-medium text-gemini-text-subtle",
  detailValue: "mt-1 truncate font-mono text-xs text-gemini-text",
  detailValuePlain: "mt-1 font-mono text-xs text-gemini-text",
  pageSkeleton: "h-52 w-full rounded-2xl",
} as const;
