import { describe, expect, test } from "bun:test";
import type { GeminiMessage } from "@/common/types";
import {
  makeStore,
  prependConversation,
  syncConversationUIMessages,
} from "@/store";
import {
  cloneMessageParts,
  deriveMessageViewFromParts,
  toWorkspaceUIMessage,
  type WorkspaceUIMessagePart,
} from "./uiMessageParts";

describe("cloneMessageParts & Redux immutability boundary", () => {
  test("cloning keeps live useChat parts extensible after Redux/Immer freezes stored snapshots", () => {
    const store = makeStore();
    store.dispatch(
      prependConversation({
        id: "conv_web_search",
        title: "Web search test",
        updatedAt: 1,
        pinned: false,
        isTemporary: false,
        gemId: null,
        messages: [],
      }),
    );

    // Simulate useChat's mutable assistant parts array after 4 streamed Web Search parts.
    const liveParts: WorkspaceUIMessagePart[] = [
      { type: "step-start" },
      {
        type: "data-search-status",
        data: { status: "preparing", queries: ["next.js 16"] },
      },
      {
        type: "data-search-status",
        data: { status: "searching", queries: ["next.js 16"] },
      },
      {
        type: "data-search-results",
        data: {
          queries: ["next.js 16"],
          sources: [
            {
              url: "https://nextjs.org",
              title: "Next.js",
              snippet: "Docs",
            },
          ],
          truncated: false,
          provider: "parallel",
          mode: "fast",
        },
      },
    ];

    const snapshotParts = cloneMessageParts(liveParts);
    const derived = deriveMessageViewFromParts(snapshotParts, { id: "msg_a1" });

    store.dispatch(
      syncConversationUIMessages({
        conversationId: "conv_web_search",
        messages: [
          {
            id: "msg_a1",
            role: "assistant",
            content: derived.textContent,
            parts: snapshotParts as unknown as GeminiMessage["parts"],
            webSearch: derived.webSearch,
            createdAt: 1,
            isStreaming: true,
          },
        ],
      }),
    );

    const storedMsg = store.getState().conversations.messagesById.msg_a1!;
    expect(Object.isFrozen(storedMsg.parts)).toBe(true);
    expect(Object.isFrozen(storedMsg.webSearch?.sources)).toBe(true);

    // Live AI SDK array and nested data must remain extensible for part index 4 (e.g. text-start).
    expect(Object.isExtensible(liveParts)).toBe(true);
    expect(() => {
      liveParts.push({ type: "text", text: "Hello from search!" });
    }).not.toThrow();
    expect(liveParts).toHaveLength(5);

    // Hydrating back from Redux must also return mutable, extensible parts.
    const hydrated = toWorkspaceUIMessage(storedMsg);
    expect(Object.isExtensible(hydrated.parts)).toBe(true);
    expect(() => {
      hydrated.parts.push({ type: "text", text: "Follow-up" });
    }).not.toThrow();
  });
});
