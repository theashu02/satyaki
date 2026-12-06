"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { Button } from "@repo/ui/button";
import type { ResponseRewriteStyle } from "@/lib/gemini/response-engine";
import type { GeminiCanvasArtifact, GeminiMessage } from "@/types/gemini";
import { AssistantMessageRow } from "./chat/assistant-message-row";
import { UserMessageRow } from "./chat/user-message-row";

interface ChatThreadProps {
  messages: GeminiMessage[];
  activeCanvasId: string | null;
  onEditUserMessage: (messageId: string, newContent: string) => void;
  onRegenerate: (assistantMessageId: string) => void;
  onRewriteResponse: (
    assistantMessageId: string,
    style: ResponseRewriteStyle,
  ) => void;
  onFeedback: (assistantMessageId: string, feedback: "up" | "down") => void;
  onOpenCanvas: (artifact: GeminiCanvasArtifact) => void;
  onOpenCodeInCanvas: (code: string, language: string) => void;
}

export function ChatThread({
  messages,
  activeCanvasId,
  onEditUserMessage,
  onRegenerate,
  onRewriteResponse,
  onFeedback,
  onOpenCanvas,
  onOpenCodeInCanvas,
}: ChatThreadProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const lastMessage = messages[messages.length - 1];
  const lastContentLength = lastMessage?.content.length ?? 0;

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, lastContentLength]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 140);
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="gemini-scrollbar h-full overflow-y-auto px-4 pb-8 pt-4 sm:px-6"
      >
        <div className="mx-auto max-w-[760px] space-y-7">
          {messages.map((message) =>
            message.role === "user" ? (
              <UserMessageRow
                key={message.id}
                message={message}
                onEdit={onEditUserMessage}
              />
            ) : (
              <AssistantMessageRow
                key={message.id}
                message={message}
                activeCanvasId={activeCanvasId}
                onRegenerate={onRegenerate}
                onRewriteResponse={onRewriteResponse}
                onFeedback={onFeedback}
                onOpenCanvas={onOpenCanvas}
                onOpenCodeInCanvas={onOpenCodeInCanvas}
              />
            ),
          )}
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
          className="absolute bottom-4 left-1/2 size-9 -translate-x-1/2 rounded-full border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] text-[var(--gemini-text)] shadow-md hover:scale-105"
        >
          <ArrowDown className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}
