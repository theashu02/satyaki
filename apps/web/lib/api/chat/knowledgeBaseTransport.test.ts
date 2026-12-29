import { describe, expect, it } from "bun:test";
import type { UIMessageChunk } from "ai";
import { serializeConversationsForStorage } from "@/common";
import {
  hydrateWorkspaceData,
  makeStore,
  materializeConversations,
  prependConversation,
} from "@/store";
import { createEdenChatTransport } from "./index";

describe("knowledge-base conversation & transport flow", () => {
  it("preserves isKnowledgeBase across Redux store, materialization, storage serialization, and hydration", () => {
    const store = makeStore();
    store.dispatch(
      prependConversation({
        id: "conv_kb_1",
        title: "Research Notes",
        updatedAt: 1_700_000_000_000,
        pinned: false,
        isTemporary: false,
        isKnowledgeBase: true,
        gemId: null,
        messages: [],
      }),
    );

    expect(store.getState().conversations.byId["conv_kb_1"]?.isKnowledgeBase).toBe(true);

    const serialized = serializeConversationsForStorage(
      materializeConversations(store.getState().conversations),
    );
    expect(serialized[0]?.isKnowledgeBase).toBe(true);

    const nextStore = makeStore();
    nextStore.dispatch(hydrateWorkspaceData({ conversations: serialized }));
    expect(nextStore.getState().conversations.byId["conv_kb_1"]?.isKnowledgeBase).toBe(true);
  });

  it("streams plain-text responses from /api/knowledge-base/query as UIMessageChunks", async () => {
    const originalFetch = globalThis.fetch;
    let capturedUrl = "";
    let capturedBody = "";

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedBody = String(init?.body ?? "");
      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode("Hello "));
          controller.enqueue(encoder.encode("[doc.pdf, p. 1]"));
          controller.close();
        },
      });
      return new Response(body, {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }) as unknown as typeof fetch;

    try {
      const transport = createEdenChatTransport(() => ({
        kind: "knowledge-base",
        body: {
          messages: [{ role: "user", content: "Summarize the doc" }],
        },
      }));

      const stream = await transport.sendMessages({
        trigger: "submit-message",
        chatId: "conv_kb_1",
        messageId: undefined,
        messages: [],
        abortSignal: undefined,
      });

      const chunks: UIMessageChunk[] = [];
      const reader = stream.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }

      expect(capturedUrl).toEndWith("/api/knowledge-base/query");
      expect(JSON.parse(capturedBody)).toEqual({
        messages: [{ role: "user", content: "Summarize the doc" }],
      });
      expect(chunks).toEqual([
        { type: "start" },
        { type: "start-step" },
        { type: "text-start", id: "text-1" },
        { type: "text-delta", id: "text-1", delta: "Hello " },
        { type: "text-delta", id: "text-1", delta: "[doc.pdf, p. 1]" },
        { type: "text-end", id: "text-1" },
        { type: "finish-step" },
        { type: "finish" },
      ]);

      // Non-2xx JSON errors unwrap the server's human-readable error string
      globalThis.fetch = (async () =>
        Response.json(
          { errorCode: "FORBIDDEN", error: "Authentication required." },
          { status: 401 },
        )) as unknown as typeof fetch;

      await expect(
        transport.sendMessages({
          trigger: "submit-message",
          chatId: "conv_kb_1",
          messageId: undefined,
          messages: [],
          abortSignal: undefined,
        }),
      ).rejects.toThrow("Authentication required.");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
