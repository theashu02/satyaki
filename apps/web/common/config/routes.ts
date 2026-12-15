export const APP_ROUTES = {
  landing: "/",
  chat: "/app",
  image: "/app/image",
  library: "/app/library",
  scheduled: "/app/scheduled",
  students: "/app/students",
  notebooks: "/app/notebooks",
  gems: "/app/gems",
} as const;

export const NON_CHAT_WORKSPACE_SEGMENTS = new Set<string>([
  "image",
  "library",
  "scheduled",
  "students",
  "notebooks",
  "gems",
]);

export function getConversationPath(conversationId: string): string {
  return `${APP_ROUTES.chat}/${encodeURIComponent(conversationId)}`;
}

export function decodeRouteParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
