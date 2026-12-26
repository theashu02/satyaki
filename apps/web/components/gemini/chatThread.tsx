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
  useChatStreamMessages,
  useChatStreamStatus,
} from "./chat/chatStreamContext";
import { LiveStatusIndicator } from "./chat/liveStatusIndicator";
import { UserMessageRow } from "./chat/userMessageRow";

function getMessageEntranceClassName(
  totalCount: number,
  index: number,
): string | undefined {
  if (totalCount > 2) return undefined;
  return index === 0
    ? "animate-gemini-first-turn"
    : "animate-gemini-assistant-enter";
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
  let content = null;
  if (role === "user") {
    content = <UserMessageRow messageId={messageId} />;
  } else if (role === "assistant") {
    content = <AssistantMessageRow messageId={messageId} />;
  }
  if (!content) return null;
  return entranceClassName ? (
    <div className={entranceClassName}>{content}</div>
  ) : (
    content
  );
});

export function ChatThread() {
  const { messages: liveMessages } = useChatStreamMessages();
  const { status: chatStatus } = useChatStreamStatus();
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const storedMessageIds = useAppSelector(selectActiveConversationMessageIds);
  const storeIsStreaming = useAppSelector(selectIsAnyStreaming);
  const isImageMode = useAppSelector(selectIsImageMode);
  const isStreaming =
    chatStatus === "submitted" || chatStatus === "streaming" || storeIsStreaming;

  const liveRolesById = useMemo(() => {
    const map = new Map<string, "user" | "assistant">();
    for (const m of liveMessages) {
      if (m.role === "user" || m.role === "assistant") {
        map.set(m.id, m.role);
      }
    }
    return map;
  }, [liveMessages]);

  const messageIds = useMemo(() => {
    if (liveMessages.length === 0) return storedMessageIds;
    const seen = new Set(storedMessageIds);
    const merged = [...storedMessageIds];
    for (const m of liveMessages) {
      if ((m.role === "user" || m.role === "assistant") && !seen.has(m.id)) {
        seen.add(m.id);
        merged.push(m.id);
      }
    }
    return merged;
  }, [liveMessages, storedMessageIds]);

  const showSubmittedIndicator =
    chatStatus === "submitted" &&
    liveMessages.length > 0 &&
    liveMessages[liveMessages.length - 1]?.role === "user";

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const rafScrollRef = useRef<number | null>(null);
  const stickToBottomRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const lastUserScrollIntentRef = useRef(0);
  const programmaticScrollRef = useRef(false);
  const prevMessageCountRef = useRef(messageIds.length);
  const [scrollDownState, setScrollDownState] = useState<{
    conversationId: string | null;
    visible: boolean;
  }>({ conversationId: activeConversationId, visible: false });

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

  const pinScrollToBottom = useCallback(
    (el: HTMLDivElement) => {
      programmaticScrollRef.current = true;
      el.scrollTop = el.scrollHeight;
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
    if (addedMessages) {
      stickToBottomRef.current = true;
    }

    if (!stickToBottomRef.current || !el) return;

    const rafId = window.requestAnimationFrame(() => {
      pinScrollToBottom(el);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeConversationId, isStreaming, messageIds.length, pinScrollToBottom]);

  useEffect(() => {
    const el = scrollRef.current;
    const contentEl = contentRef.current;
    if (!el) return;

    let lastHeight = el.clientHeight;
    let lastContentHeight = contentEl?.scrollHeight ?? 0;

    const handleResize = () => {
      if (stickToBottomRef.current) {
        pinScrollToBottom(el);
        return;
      }
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollDown(distanceFromBottom > 140);
    };

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver((entries) => {
            for (const entry of entries) {
              if (entry.target === el) {
                const nextHeight = entry.contentRect.height ?? el.clientHeight;
                if (Math.abs(nextHeight - lastHeight) > 2) {
                  lastHeight = nextHeight;
                  handleResize();
                }
              } else if (contentEl && entry.target === contentEl) {
                const nextContentHeight = contentEl.scrollHeight;
                if (Math.abs(nextContentHeight - lastContentHeight) > 2) {
                  lastContentHeight = nextContentHeight;
                  handleResize();
                }
              }
            }
          });

    observer?.observe(el);
    if (contentEl) {
      observer?.observe(contentEl);
    }
    return () => {
      observer?.disconnect();
      if (rafScrollRef.current !== null) {
        window.cancelAnimationFrame(rafScrollRef.current);
        rafScrollRef.current = null;
      }
    };
  }, [pinScrollToBottom, setShowScrollDown]);

  const markUserScrollIntent = () => {
    lastUserScrollIntentRef.current = performance.now();
  };

  const handleScroll = () => {
    if (rafScrollRef.current !== null) return;
    rafScrollRef.current = window.requestAnimationFrame(() => {
      rafScrollRef.current = null;
      const el = scrollRef.current;
      if (!el) return;
      const prevTop = lastScrollTopRef.current;
      const nextTop = el.scrollTop;
      lastScrollTopRef.current = nextTop;

      if (programmaticScrollRef.current) {
        programmaticScrollRef.current = false;
        return;
      }

      const distanceFromBottom = el.scrollHeight - nextTop - el.clientHeight;
      const scrolledUp = nextTop < prevTop - 4;
      const hasRecentUserIntent =
        performance.now() - lastUserScrollIntentRef.current < 500;

      if (scrolledUp && distanceFromBottom > 140) {
        if (hasRecentUserIntent) {
          stickToBottomRef.current = false;
          setShowScrollDown(true);
        } else if (stickToBottomRef.current) {
          pinScrollToBottom(el);
        }
      } else if (distanceFromBottom <= 40) {
        stickToBottomRef.current = true;
        setShowScrollDown(false);
      }
    });
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onWheel={markUserScrollIntent}
        onTouchStart={markUserScrollIntent}
        onPointerDown={markUserScrollIntent}
        onLoadCapture={() => {
          if (stickToBottomRef.current && scrollRef.current) {
            pinScrollToBottom(scrollRef.current);
          }
        }}
        className="no-scrollbar h-full overflow-x-hidden overflow-y-auto px-4 py-4 [overflow-anchor:none] sm:px-6 sm:pb-0 sm:pt-4"
      >
        <div ref={contentRef} className="w-full space-y-7">
          {messageIds.map((messageId, index) => (
            <ChatMessageRow
              key={messageId}
              messageId={messageId}
              fallbackRole={liveRolesById.get(messageId)}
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

      {/* Soft upward fade separating scrolling thread from docked composer */}
      <div
        aria-hidden="true"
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
