export const chatKeys = {
  all: ["chats"] as const,
  list: () => [...chatKeys.all, "list"] as const,
} as const;

export const userKeys = {
  me: ["user", "me"] as const,
} as const;
