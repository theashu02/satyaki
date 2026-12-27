"use client";

import { memo, useMemo } from "react";
import { ArrowDown } from "lucide-react";
import { Button } from "@repo/ui/button";
import { CHAT_THREAD_STYLES } from "@/css/workspace.styles";
import { useChatThreadScroll } from "@/hooks/workspaceHooks/useChatThreadScroll";
import {
  selectActiveConversationMessageIds,
  selectIsAnyStreaming,
  selectIsImageMode,
  selectMessageById,
} from "@/store";
import { useAppSelector } from "@/store/hooks";
import { AssistantMessageRow } from "../chat/assistantMessageRow";
import { useChatStreamStatus, useLiveThreadMeta } from "../chat/chatStreamContext";
import { LiveStatusIndicator } from "../chat/liveStatusIndicator";
import { UserMessageRow } from "../chat/userMessageRow";
import { GeminiSparkleIcon } from "./geminiIcons";

function getMessageEntranceClassName(totalCount: number, index: number): string | undefined {
  if (totalCount > 2) return undefined;
  return index === 0 ? CHAT_THREAD_STYLES.firstTurnEnter : CHAT_THREAD_STYLES.assistantEnter;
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
  const storedRole = useAppSelector((state) => selectMessageById(state, messageId)?.role);
  const role = storedRole ?? fallbackRole;
  if (!role) return null;

  const content =
    role === "user" ? (
      <UserMessageRow messageId={messageId} />
    ) : (
      <AssistantMessageRow messageId={messageId} />
    );

  return entranceClassName ? <div className={entranceClassName}>{content}</div> : content;
});

export function ChatThread() {
  const liveMeta = useLiveThreadMeta();
  const { status: chatStatus } = useChatStreamStatus();
  const activeConversationId = useAppSelector((state) => state.workspaceUi.activeConversationId);
  const storedMessageIds = useAppSelector(selectActiveConversationMessageIds);
  const storeIsStreaming = useAppSelector(selectIsAnyStreaming);
  const isImageMode = useAppSelector(selectIsImageMode);
  const isStreaming = chatStatus === "submitted" || chatStatus === "streaming" || storeIsStreaming;

  const messageIds = useMemo(() => {
    if (liveMeta.ids.length === 0) return storedMessageIds;
    const seen = new Set(storedMessageIds);
    const extra = liveMeta.ids.filter((id) => !seen.has(id));
    return extra.length > 0 ? [...storedMessageIds, ...extra] : storedMessageIds;
  }, [liveMeta.ids, storedMessageIds]);

  const showSubmittedIndicator = chatStatus === "submitted" && liveMeta.lastRole === "user";
  const { scrollRef, contentRef, bottomAnchorRef, showScrollDown, handleScroll, scrollToBottom } =
    useChatThreadScroll(activeConversationId, isStreaming, messageIds.length);

  return (
    <div className={CHAT_THREAD_STYLES.root}>
      <div ref={scrollRef} onScroll={handleScroll} className={CHAT_THREAD_STYLES.scrollArea}>
        <div ref={contentRef} className={CHAT_THREAD_STYLES.content}>
          {messageIds.map((messageId, index) => (
            <ChatMessageRow
              key={messageId}
              messageId={messageId}
              fallbackRole={liveMeta.rolesById.get(messageId)}
              entranceClassName={getMessageEntranceClassName(messageIds.length, index)}
            />
          ))}
          {showSubmittedIndicator ? (
            <article className={CHAT_THREAD_STYLES.submittedArticle}>
              <div className={CHAT_THREAD_STYLES.submittedIconWrap}>
                <GeminiSparkleIcon className={CHAT_THREAD_STYLES.submittedSparkle} isStreaming />
              </div>
              <div className={CHAT_THREAD_STYLES.submittedBody}>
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
          <div ref={bottomAnchorRef} className={CHAT_THREAD_STYLES.bottomAnchor} />
        </div>
      </div>

      <div className={CHAT_THREAD_STYLES.bottomFade} />

      {showScrollDown ? (
        <Button
          variant="outline"
          size="icon"
          onClick={scrollToBottom}
          className={CHAT_THREAD_STYLES.scrollDownBtn}
        >
          <ArrowDown className={CHAT_THREAD_STYLES.scrollDownIcon} />
        </Button>
      ) : null}
    </div>
  );
}
