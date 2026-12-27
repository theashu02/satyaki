"use client";

import { Skeleton } from "@repo/ui/skeleton";
import { CONVERSATION_ROUTE_STYLES } from "@/css/routes.styles";
import { useConversationRouteSync } from "@/hooks/routeHooks/useConversationRouteSync";
import { ChatThreadView } from "../workspace/chatThreadView";

export function ConversationRoute({ conversationId }: { conversationId: string }) {
  const { showSkeleton } = useConversationRouteSync(conversationId);

  if (showSkeleton) {
    return (
      <div className={CONVERSATION_ROUTE_STYLES.skeletonRoot}>
        <Skeleton className={CONVERSATION_ROUTE_STYLES.skeletonUser} />
        <Skeleton className={CONVERSATION_ROUTE_STYLES.skeletonAssistant} />
      </div>
    );
  }

  return <ChatThreadView />;
}
