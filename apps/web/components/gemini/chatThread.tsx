"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { shallowEqual } from "react-redux";
import { Button } from "@repo/ui/button";
import { useAppSelector } from "@/store/hooks";
import {
  selectActiveConversation,
  selectActiveConversationMessageIds,
  selectIsAnyStreaming,
  selectMessageById,
} from "@/store/selectors";
import { AssistantMessageRow } from "./chat/assistantMessageRow";
import { UserMessageRow } from "./chat/userMessageRow";

const ChatMessageRow = memo(function ChatMessageRow({
  messageId,
}: {
  messageId: string;
}) {
  const role = useAppSelector(
    (state) => selectMessageById(state, messageId)?.role,
  );
  if (role === "user") return <UserMessageRow messageId={messageId} />;
  if (role === "assistant") return <AssistantMessageRow messageId={messageId} />;
  return null;
});

export function ChatThread() {
  const messageIds = useAppSelector(
    selectActiveConversationMessageIds,
    shallowEqual,
  );
  const isStreaming = useAppSelector(selectIsAnyStreaming);
  const judgeStatus = useAppSelector(
    (state) => state.arenaStream.judge.status,
  );
  const lastContentLength = useAppSelector((state) => {
    const conv = selectActiveConversation(state);
    const last = conv?.messages[conv.messages.length - 1];
    if (!last || last.isArena) return 0;
    return (
      last.content.length +
      (last.generatedImage?.stage.length ?? 0) +
      (last.generatedImage?.refinedPrompt?.length ?? 0)
    );
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const rafScrollRef = useRef<number | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const stickToBottomRef = useRef(true);
  const prevMessageCountRef = useRef(messageIds.length);
  const [showScrollDown, setShowScrollDown] = useState(false);

  useEffect(() => {
    const addedMessages = messageIds.length > prevMessageCountRef.current;
    prevMessageCountRef.current = messageIds.length;
    if (addedMessages) {
      stickToBottomRef.current = true;
    }

    if (!stickToBottomRef.current) return;

    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
    }
    autoScrollRafRef.current = window.requestAnimationFrame(() => {
      autoScrollRafRef.current = null;
      bottomAnchorRef.current?.scrollIntoView({
        behavior: isStreaming ? "auto" : "smooth",
      });
    });
  }, [isStreaming, judgeStatus, messageIds.length, lastContentLength]);

  useEffect(() => {
    return () => {
      if (rafScrollRef.current !== null) {
        window.cancelAnimationFrame(rafScrollRef.current);
        rafScrollRef.current = null;
      }
      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
    };
  }, []);

  const handleScroll = () => {
    if (rafScrollRef.current !== null) return;
    rafScrollRef.current = window.requestAnimationFrame(() => {
      rafScrollRef.current = null;
      const el = scrollRef.current;
      if (!el) return;
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      const isFarFromBottom = distanceFromBottom > 140;
      stickToBottomRef.current = !isFarFromBottom;
      setShowScrollDown(isFarFromBottom);
    });
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="gemini-scrollbar h-full overflow-x-hidden overflow-y-auto px-4 py-4 sm:px-6"
      >
        <div className="w-full space-y-5">
          {messageIds.map((messageId) => (
            <ChatMessageRow key={messageId} messageId={messageId} />
          ))}
          <div ref={bottomAnchorRef} className="h-1" />
        </div>
      </div>

      {showScrollDown ? (
        <Button
          variant="outline"
          size="icon"
          onClick={() =>
            bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" })
          }
          className="absolute bottom-4 left-1/2 size-9 -translate-x-1/2 rounded-full border-gemini-border bg-gemini-surface-elevated text-gemini-text shadow-xl"
        >
          <ArrowDown className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}
