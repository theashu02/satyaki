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
  pdf: {
    all: ["pdf"] as const,
    job: (jobId: string) => ["pdf", "job", jobId] as const,
    artifact: (artifactId: string) => ["pdf", "artifact", artifactId] as const,
    chatArtifacts: (chatId: string) =>
      ["pdf", "chat-artifacts", chatId] as const,
  },
} as const;
