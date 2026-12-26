"use client";

import { selectIsAnyStreaming } from "@/store";
import { useAppSelector } from "@/store/hooks";
import { useChatStreamStatus } from "../chat/chatStreamContext";

export function useComposerStreaming(): boolean {
  const { status } = useChatStreamStatus();
  const storeIsStreaming = useAppSelector(selectIsAnyStreaming);
  return status === "submitted" || status === "streaming" || storeIsStreaming;
}
