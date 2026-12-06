export const queryKeys = {
  health: ["health"] as const,
  conversation: (conversationId: string) =>
    ["conversation", conversationId] as const,
  conversationHistory: (conversationId: string) =>
    ["conversation", conversationId, "history"] as const,
  leaderboard: ["leaderboard"] as const,
  quotas: ["quotas"] as const,
};
