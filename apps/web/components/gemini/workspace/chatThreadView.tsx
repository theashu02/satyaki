"use client";

import { CHAT_THREAD_VIEW_STYLES } from "@/css/workspace.styles";
import { selectActiveSourcesMessageId, selectIsImageMode } from "@/store";
import { useAppSelector } from "@/store/hooks";
import { WebSearchRightPanel } from "../chat/webSearchSourcesPanel";
import { PromptComposer } from "../composer/promptComposer";
import { ChatThread } from "./chatThread";

export function ChatThreadView() {
  const isImageMode = useAppSelector(selectIsImageMode);
  const hasSourcesTarget = useAppSelector((state) => Boolean(selectActiveSourcesMessageId(state)));

  return (
    <div className={CHAT_THREAD_VIEW_STYLES.root}>
      <div className={CHAT_THREAD_VIEW_STYLES.mainCol}>
        <ChatThread />

        <div className={CHAT_THREAD_VIEW_STYLES.composerArea}>
          <div className={CHAT_THREAD_VIEW_STYLES.composerInner}>
            <PromptComposer menuPlacement="up" imageMode={isImageMode} />
            <p className={CHAT_THREAD_VIEW_STYLES.disclaimer}>
              Satyaki can make mistakes, so double-check it.
            </p>
          </div>
        </div>
      </div>

      {hasSourcesTarget ? <WebSearchRightPanel /> : null}
    </div>
  );
}
