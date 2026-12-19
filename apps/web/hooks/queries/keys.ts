export const queryKeys = {
  health: ["health"] as const,
  chat: {
    all: ["chat"] as const,
    lastRun: () => ["chat", "last-run"] as const,
  },
  connectors: {
    all: ["connectors"] as const,
    catalog: () => ["connectors", "catalog"] as const,
    list: () => ["connectors", "list"] as const,
  },
  images: {
    all: ["images"] as const,
    templates: (category?: string | null) =>
      ["images", "templates", category ?? "all"] as const,
    list: (limit?: number, offset?: number) =>
      ["images", "list", limit ?? 40, offset ?? 0] as const,
    lastRun: () => ["images", "last-run"] as const,
    blob: (url: string) => ["images", "blob", url] as const,
  },
  documents: {
    all: ["documents"] as const,
    detail: (documentId: string) =>
      ["documents", "detail", documentId] as const,
    source: (documentId: string, version: number) =>
      ["documents", "source", documentId, version] as const,
  },
} as const;
