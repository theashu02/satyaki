"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { shallowEqual } from "react-redux";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { useAppSelector } from "@/store/hooks";
import {
  selectActiveConversation,
  selectActiveConversationMessageIds,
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
  const isStreaming = useAppSelector(
    (state) => state.arenaStream.isStreaming || state.composer.isStreaming,
  );
  const judgeStatus = useAppSelector(
    (state) => state.arenaStream.judge.status,
  );
  const hasArenaTurn = useAppSelector((state) =>
    Boolean(selectActiveConversation(state)?.messages.some((m) => m.isArena)),
  );
  const lastContentLength = useAppSelector((state) => {
    const conv = selectActiveConversation(state);
    const last = conv?.messages[conv.messages.length - 1];
    if (!last || last.isArena) return 0;
    return last.content.length;
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const rafScrollRef = useRef<number | null>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({
      behavior: isStreaming ? "auto" : "smooth",
    });
  }, [isStreaming, judgeStatus, messageIds.length, lastContentLength]);

  useEffect(() => {
    return () => {
      if (rafScrollRef.current !== null) {
        window.cancelAnimationFrame(rafScrollRef.current);
        rafScrollRef.current = null;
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
      setShowScrollDown(distanceFromBottom > 140);
    });
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="gemini-scrollbar h-full overflow-y-auto px-4 pb-8 pt-4 sm:px-6"
      >
        <div
          className={cn(
            "mx-auto space-y-7",
            hasArenaTurn ? "max-w-272" : "max-w-190",
          )}
        >
          {messageIds.map((messageId) => (
            <ChatMessageRow key={messageId} messageId={messageId} />
          ))}
          <div ref={bottomAnchorRef} className="h-2" />
        </div>
      </div>

      {showScrollDown ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() =>
            bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" })
          }
          aria-label="Scroll to bottom"
          className="absolute bottom-4 left-1/2 size-9 -translate-x-1/2 rounded-full border-gemini-border bg-gemini-surface-elevated text-gemini-text shadow-md hover:scale-105"
        >
          <ArrowDown className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}
