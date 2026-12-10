export const queryKeys = {
  health: ["health"] as const,
  compare: {
    all: ["compare"] as const,
    lastRun: () => ["compare", "last-run"] as const,
  },
  conversation: (conversationId: string) =>
    ["conversation", conversationId] as const,
  conversationHistory: (conversationId: string) =>
    ["conversation", conversationId, "history"] as const,
  leaderboard: ["leaderboard"] as const,
  quotas: ["quotas"] as const,
  images: {
    all: ["images"] as const,
    lastRun: () => ["images", "last-run"] as const,
  },
} as const;
