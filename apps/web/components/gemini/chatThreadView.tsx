"use client";

import { selectActiveSourcesMessageId, selectIsImageMode } from "@/store";
import { useAppSelector } from "@/store/hooks";
import { ChatThread } from "./chatThread";
import { WebSearchRightPanel } from "./chat/webSearchSourcesPanel";
import { PromptComposer } from "./composer/promptComposer";

export function ChatThreadView() {
  const isImageMode = useAppSelector(selectIsImageMode);
  const hasSourcesTarget = useAppSelector((state) =>
    Boolean(selectActiveSourcesMessageId(state)),
  );

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <ChatThread />

        <div className="pb-safe relative z-10 shrink-0 bg-gemini-bg px-3 pt-1 sm:px-6">
          <div className="mx-auto max-w-165">
            <PromptComposer menuPlacement="up" imageMode={isImageMode} />
            <p className="py-3 text-center text-[11.5px] text-gemini-text-subtle">
              Satyaki can make mistakes, so double-check it.
            </p>
          </div>
        </div>
      </div>

      {hasSourcesTarget ? <WebSearchRightPanel /> : null}
    </div>
  );
}
