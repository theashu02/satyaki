"use client";

import { useAppSelector } from "@/store/hooks";
import { selectIsImageMode } from "@/store/selectors";
import { ChatThread } from "./chatThread";
import { PromptComposer } from "./promptComposer";

export function ChatThreadView() {
  const isImageMode = useAppSelector(selectIsImageMode);

  return (
    <>
      <ChatThread />

      <div className="pb-safe relative z-10 shrink-0 bg-gemini-bg px-3 pb-2.5 pt-1 sm:px-6 sm:pb-3.5">
        <div className="mx-auto max-w-165">
          <PromptComposer menuPlacement="up" imageMode={isImageMode} />
          <p className="mt-1.5 text-center text-[11px] tracking-wide text-gemini-text-subtle">
            Satyaki can make mistakes, so double-check it.
          </p>
        </div>
      </div>
    </>
  );
}
