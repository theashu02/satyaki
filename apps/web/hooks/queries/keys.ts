export const queryKeys = {
  health: ["health"] as const,
  compare: {
    all: ["compare"] as const,
    lastRun: () => ["compare", "last-run"] as const,
  },
  connectors: {
    all: ["connectors"] as const,
    catalog: () => ["connectors", "catalog"] as const,
    list: () => ["connectors", "list"] as const,
  },
  images: {
    all: ["images"] as const,
    lastRun: () => ["images", "last-run"] as const,
    blob: (url: string) => ["images", "blob", url] as const,
  },
} as const;
