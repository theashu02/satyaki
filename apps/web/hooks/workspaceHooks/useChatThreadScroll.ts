"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SCROLL_PIN_THRESHOLD_PX = 40;
const SCROLL_BUTTON_THRESHOLD_PX = 140;

function getDistanceFromBottom(el: HTMLDivElement): number {
  return el.scrollHeight - el.scrollTop - el.clientHeight;
}

export function useChatThreadScroll(
  activeConversationId: string | null,
  isStreaming: boolean,
  messageCount: number,
) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const programmaticScrollRef = useRef(false);
  const prevMessageCountRef = useRef(messageCount);
  const [scrollDownState, setScrollDownState] = useState({
    conversationId: activeConversationId,
    visible: false,
  });

  const showScrollDown =
    scrollDownState.conversationId === activeConversationId && scrollDownState.visible;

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
    const addedMessages = messageCount > prevMessageCountRef.current;
    prevMessageCountRef.current = messageCount;
    if (addedMessages) stickToBottomRef.current = true;
    if (!stickToBottomRef.current || !el) return;

    const rafId = window.requestAnimationFrame(() => pinToBottom(el));
    return () => window.cancelAnimationFrame(rafId);
  }, [activeConversationId, isStreaming, messageCount, pinToBottom]);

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

  const handleScroll = useCallback(() => {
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
  }, [setShowScrollDown]);

  const scrollToBottom = useCallback(() => {
    stickToBottomRef.current = true;
    setShowScrollDown(false);
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [setShowScrollDown]);

  return {
    scrollRef,
    contentRef,
    bottomAnchorRef,
    showScrollDown,
    handleScroll,
    scrollToBottom,
  };
}
