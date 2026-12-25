export const APP_ROUTES = {
  landing: "/",
  chat: "/app",
  image: "/app/image",
  library: "/app/library",
  scheduled: "/app/scheduled",
  students: "/app/students",
  notebooks: "/app/notebooks",
  knowledgeBase: "/app/knowledge-base",
  knowledgeBaseCreate: "/app/knowledge-base/create",
  gems: "/app/gems",
  plugins: "/app/plugins",
} as const;

export const NON_CHAT_WORKSPACE_SEGMENTS = new Set<string>([
  "image",
  "library",
  "scheduled",
  "students",
  "notebooks",
  "knowledge-base",
  "gems",
  "plugins",
]);

export function getConversationPath(conversationId: string): string {
  return `${APP_ROUTES.chat}/${encodeURIComponent(conversationId)}`;
}

export function getPluginPath(providerId: string): string {
  return `${APP_ROUTES.plugins}/${encodeURIComponent(providerId)}`;
}

export function decodeRouteParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
