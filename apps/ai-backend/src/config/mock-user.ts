export const MOCK_USER = {
  id: "mock-user-1",
  threadId: "mock-thread-1",
} as const;

export function resolveSession(input?: { userId?: string; threadId?: string }) {
  return {
    userId: input?.userId?.trim() || MOCK_USER.id,
    threadId: input?.threadId?.trim() || MOCK_USER.threadId,
  };
}
