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
  entranceClassName,
}: {
  messageId: string;
  entranceClassName?: string;
}) {
  const role = useAppSelector(
    (state) => selectMessageById(state, messageId)?.role,
  );
  if (!role) return null;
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
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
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
      (last.generatedImage?.refinedPrompt?.length ?? 0) +
      (last.webSearch?.status.length ?? 0) +
      (last.webSearch?.sources.length ?? 0)
    );
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const rafScrollRef = useRef<number | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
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

  const setShowScrollDown = (visible: boolean) => {
    setScrollDownState({ conversationId: activeConversationId, visible });
  };

  const pinScrollToBottom = (el: HTMLDivElement) => {
    programmaticScrollRef.current = true;
    el.scrollTop = el.scrollHeight;
    lastScrollTopRef.current = el.scrollTop;
    setScrollDownState({ conversationId: activeConversationId, visible: false });
  };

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

    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
    }
    autoScrollRafRef.current = window.requestAnimationFrame(() => {
      autoScrollRafRef.current = null;
      pinScrollToBottom(el);
    });
  }, [activeConversationId, isStreaming, judgeStatus, messageIds.length, lastContentLength]);

  useEffect(() => {
    const el = scrollRef.current;
    const contentEl = contentRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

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

    const observer = new ResizeObserver((entries) => {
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

    observer.observe(el);
    if (contentEl) {
      observer.observe(contentEl);
    }
    return () => {
      observer.disconnect();
      if (rafScrollRef.current !== null) {
        window.cancelAnimationFrame(rafScrollRef.current);
        rafScrollRef.current = null;
      }
      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
    };
  }, [activeConversationId]);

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
          // Restore scroll position if layout/media swap briefly shifted scrollTop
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
        className="gemini-scrollbar h-full overflow-x-hidden overflow-y-auto px-4 pb-6 pt-3 [overflow-anchor:none] sm:px-6 sm:pb-8 sm:pt-4"
      >
        <div ref={contentRef} className="w-full space-y-6">
          {messageIds.map((messageId, index) => {
            const entranceClassName =
              messageIds.length <= 2
                ? index === 0
                  ? "animate-gemini-first-turn"
                  : "animate-gemini-assistant-enter"
                : undefined;
            return (
              <ChatMessageRow
                key={messageId}
                messageId={messageId}
                entranceClassName={entranceClassName}
              />
            );
          })}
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
