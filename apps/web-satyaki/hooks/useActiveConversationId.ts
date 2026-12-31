"use client";

import { useParams } from "next/navigation";
import { readConversationIdParam } from "@/lib/routes";

export function useActiveConversationId(): string | null {
  const params = useParams<{ conversationId?: string | string[] }>();
  return readConversationIdParam(params?.conversationId);
}
