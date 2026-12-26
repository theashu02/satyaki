"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  selectActiveConversationMessageIds,
  selectIsAnyStreaming,
  selectIsImageMode,
  selectMessageById,
} from "@/store";
import { useAppSelector } from "@/store/hooks";
import { GeminiSparkleIcon } from "./geminiIcons";
import { AssistantMessageRow } from "./chat/assistantMessageRow";
import {
  useChatStreamStatus,
  useLiveThreadMeta,
} from "./chat/chatStreamContext";
import { LiveStatusIndicator } from "./chat/liveStatusIndicator";
import { UserMessageRow } from "./chat/userMessageRow";

const SCROLL_PIN_THRESHOLD_PX = 40;
const SCROLL_BUTTON_THRESHOLD_PX = 140;

function getMessageEntranceClassName(
  totalCount: number,
  index: number,
): string | undefined {
  if (totalCount > 2) return undefined;
  return index === 0
    ? "animate-gemini-first-turn"
    : "animate-gemini-assistant-enter";
}

function getDistanceFromBottom(el: HTMLDivElement): number {
  return el.scrollHeight - el.scrollTop - el.clientHeight;
}

const ChatMessageRow = memo(function ChatMessageRow({
  messageId,
  fallbackRole,
  entranceClassName,
}: {
  messageId: string;
  fallbackRole?: "user" | "assistant";
  entranceClassName?: string;
}) {
  const storedRole = useAppSelector(
    (state) => selectMessageById(state, messageId)?.role,
  );
  const role = storedRole ?? fallbackRole;
  const content =
    role === "user" ? (
      <UserMessageRow messageId={messageId} />
    ) : role === "assistant" ? (
      <AssistantMessageRow messageId={messageId} />
    ) : null;

  if (!content) return null;
  return entranceClassName ? (
    <div className={entranceClassName}>{content}</div>
  ) : (
    content
  );
});

export function ChatThread() {
  const liveMeta = useLiveThreadMeta();
  const { status: chatStatus } = useChatStreamStatus();
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const storedMessageIds = useAppSelector(selectActiveConversationMessageIds);
  const storeIsStreaming = useAppSelector(selectIsAnyStreaming);
  const isImageMode = useAppSelector(selectIsImageMode);
  const isStreaming =
    chatStatus === "submitted" || chatStatus === "streaming" || storeIsStreaming;

  const messageIds = useMemo(() => {
    if (liveMeta.ids.length === 0) return storedMessageIds;
    const seen = new Set(storedMessageIds);
    const extra = liveMeta.ids.filter((id) => !seen.has(id));
    return extra.length > 0 ? [...storedMessageIds, ...extra] : storedMessageIds;
  }, [liveMeta.ids, storedMessageIds]);

  const showSubmittedIndicator =
    chatStatus === "submitted" && liveMeta.lastRole === "user";

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const programmaticScrollRef = useRef(false);
  const prevMessageCountRef = useRef(messageIds.length);
  const [scrollDownState, setScrollDownState] = useState({
    conversationId: activeConversationId,
    visible: false,
  });

  const showScrollDown =
    scrollDownState.conversationId === activeConversationId &&
    scrollDownState.visible;

  const setShowScrollDown = useCallback(
    (visible: boolean) => {
      setScrollDownState((prev) =>
        prev.conversationId === activeConversationId && prev.visible === visible
          ? prev
          : { conversationId: activeConversationId, visible },
      );
    },
    [activeConversationId],
  );

  const pinToBottom = useCallback(
    (el: HTMLDivElement) => {
      const prevTop = el.scrollTop;
      el.scrollTop = el.scrollHeight;
      if (el.scrollTop !== prevTop) {
        programmaticScrollRef.current = true;
      }
      lastScrollTopRef.current = el.scrollTop;
      setShowScrollDown(false);
    },
    [setShowScrollDown],
  );

  useEffect(() => {
    stickToBottomRef.current = true;
    prevMessageCountRef.current = 0;
  }, [activeConversationId]);

  useEffect(() => {
    const el = scrollRef.current;
    const addedMessages = messageIds.length > prevMessageCountRef.current;
    prevMessageCountRef.current = messageIds.length;
    if (addedMessages) stickToBottomRef.current = true;
    if (!stickToBottomRef.current || !el) return;

    const rafId = window.requestAnimationFrame(() => pinToBottom(el));
    return () => window.cancelAnimationFrame(rafId);
  }, [activeConversationId, isStreaming, messageIds.length, pinToBottom]);

  useEffect(() => {
    const el = scrollRef.current;
    const contentEl = contentRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      if (stickToBottomRef.current) {
        pinToBottom(el);
      } else {
        setShowScrollDown(getDistanceFromBottom(el) > SCROLL_BUTTON_THRESHOLD_PX);
      }
    });

    observer.observe(el);
    if (contentEl) observer.observe(contentEl);
    return () => observer.disconnect();
  }, [pinToBottom, setShowScrollDown]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const nextTop = el.scrollTop;
    const scrolledUp = nextTop < lastScrollTopRef.current - 2;
    lastScrollTopRef.current = nextTop;

    if (programmaticScrollRef.current) {
      programmaticScrollRef.current = false;
      return;
    }

    const distance = getDistanceFromBottom(el);
    if (scrolledUp && distance > SCROLL_PIN_THRESHOLD_PX) {
      stickToBottomRef.current = false;
      if (distance > SCROLL_BUTTON_THRESHOLD_PX) setShowScrollDown(true);
    } else if (distance <= SCROLL_PIN_THRESHOLD_PX) {
      stickToBottomRef.current = true;
      setShowScrollDown(false);
    }
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="no-scrollbar h-full overflow-x-hidden overflow-y-auto px-4 py-4 [overflow-anchor:none] sm:px-6 sm:pb-0 sm:pt-4"
      >
        <div ref={contentRef} className="w-full space-y-7">
          {messageIds.map((messageId, index) => (
            <ChatMessageRow
              key={messageId}
              messageId={messageId}
              fallbackRole={liveMeta.rolesById.get(messageId)}
              entranceClassName={getMessageEntranceClassName(
                messageIds.length,
                index,
              )}
            />
          ))}
          {showSubmittedIndicator ? (
            <article className="animate-gemini-assistant-enter mx-auto flex w-full max-w-177 min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3.5">
              <div className="flex shrink-0 items-center gap-2 sm:mt-0.5">
                <GeminiSparkleIcon className="size-5.5 sm:size-6" isStreaming />
              </div>
              <div className="min-w-0 flex-1">
                <LiveStatusIndicator
                  status={{
                    key: isImageMode ? "image-submitted" : "chat-submitted",
                    phase: "thinking",
                    label: isImageMode ? "Preparing image..." : "Thinking...",
                  }}
                />
              </div>
            </article>
          ) : null}
          <div ref={bottomAnchorRef} className="h-4" />
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-linear-to-t from-gemini-bg to-transparent"
      />

      {showScrollDown ? (
        <Button
          variant="outline"
          size="icon"
          aria-label="Scroll to bottom"
          onClick={() => {
            stickToBottomRef.current = true;
            setShowScrollDown(false);
            bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
          }}
          className="absolute bottom-5 left-1/2 z-10 size-10 -translate-x-1/2 rounded-full border-gemini-border/75 bg-gemini-surface-elevated text-gemini-text shadow-gemini-elevated hover:bg-gemini-surface"
        >
          <ArrowDown className="size-4.5" />
        </Button>
      ) : null}
    </div>
  );
}
