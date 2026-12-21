import { Skeleton } from "@repo/ui/skeleton";

const SKELETON_ROWS = [0, 1, 2, 3, 4, 5] as const;

export function PluginsDirectorySkeleton() {
  return (
    <div className="space-y-8 pt-2" aria-busy="true" aria-label="Loading plugins">
      {[0, 1].map((section) => (
        <div key={section} className="space-y-4">
          <Skeleton className="bg-gemini-surface-hover h-5 w-32 rounded-md" />
          <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            {SKELETON_ROWS.map((row) => (
              <div key={row} className="flex items-center gap-3 py-2">
                <Skeleton className="bg-gemini-surface-hover size-9 shrink-0 rounded-[8px]" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="bg-gemini-surface-hover h-4 w-28 max-w-full rounded" />
                  <Skeleton className="bg-gemini-surface-hover/70 h-3.5 w-44 max-w-full rounded" />
                </div>
                <Skeleton className="bg-gemini-surface-hover/60 size-6 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function PluginDetailSkeleton() {
  return (
    <div className="space-y-6 pt-2" aria-busy="true" aria-label="Loading plugin">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <Skeleton className="bg-gemini-surface-hover size-14 shrink-0 rounded-xl" />
          <div className="min-w-0 space-y-2">
            <Skeleton className="bg-gemini-surface-hover h-5 w-36 max-w-full rounded" />
            <Skeleton className="bg-gemini-surface-hover/70 h-4 w-56 max-w-full rounded" />
          </div>
        </div>
        <Skeleton className="bg-gemini-surface-hover h-9 w-28 rounded-full" />
      </div>
      <Skeleton className="bg-gemini-surface-hover/60 h-56 w-full rounded-2xl" />
    </div>
  );
}

export function PluginSetupSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading connector setup">
      <Skeleton className="h-10 w-48 max-w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-9 w-32 rounded-full" />
    </div>
  );
}

export function PluginDialogLoading() {
  return (
    <p
      role="status"
      className="bg-gemini-surface-elevated text-gemini-text fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm shadow-lg"
    >
      Opening dialog…
    </p>
  );
}
