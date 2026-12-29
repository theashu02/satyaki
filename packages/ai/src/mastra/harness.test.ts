import { describe, expect, it } from "bun:test";
import { tool } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { z } from "zod";
import {
  createAgentRequestContext,
  createSatyakiHarness,
  resolveAgentMemoryOption,
  streamAgentToTextResponse,
  streamAgentToUIMessageResponse,
} from "./index.js";

const ZERO_USAGE = {
  inputTokens: {
    total: 5,
    noCache: 5,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: {
    total: 5,
    text: 5,
    reasoning: undefined,
  },
};

function makeTextModel(text: string) {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "text-start", id: "t1" });
          controller.enqueue({ type: "text-delta", id: "t1", delta: text });
          controller.enqueue({ type: "text-end", id: "t1" });
          controller.enqueue({
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage: ZERO_USAGE,
          });
          controller.close();
        },
      }),
    }),
  });
}

describe("Mastra SatyakiHarness", () => {
  it("registers chat, knowledgeBase, and image agents and closes cleanly without MongoDB", async () => {
    const harness = createSatyakiHarness({ enabled: false });
    expect(harness.chatAgent.id).toBe("satyaki-chat");
    expect(harness.knowledgeBaseAgent.id).toBe("satyaki-kb");
    expect(harness.imageAgent.id).toBe("satyaki-image");
    expect(harness.memory).toBeUndefined();
    expect(harness.storage).toBeNull();
    await harness.close();
  });

  it("resolves memory options only when memory, threadId, and resourceId are present", () => {
    const fakeMemory = {} as never;
    expect(resolveAgentMemoryOption(undefined, { threadId: "t1", resourceId: "u1" })).toBeUndefined();
    expect(resolveAgentMemoryOption(fakeMemory, { threadId: "t1" })).toBeUndefined();
    expect(resolveAgentMemoryOption(fakeMemory, { resourceId: "u1" })).toBeUndefined();
    expect(
      resolveAgentMemoryOption(fakeMemory, {
        threadId: "t1",
        resourceId: "u1",
      }),
    ).toEqual({ thread: "t1", resource: "u1" });
    expect(
      resolveAgentMemoryOption(fakeMemory, {
        threadId: "t1",
        resourceId: "u1",
        readOnly: true,
      }),
    ).toEqual({ thread: "t1", resource: "u1", options: { readOnly: true } });
  });

  it("streams UI messages with custom beforeStream data parts and tool execution", async () => {
    const harness = createSatyakiHarness({ enabled: false });
    let step = 0;
    const toolModel = new MockLanguageModelV4({
      doStream: async () => {
        step += 1;
        return {
          stream: new ReadableStream({
            start(controller) {
              if (step === 1) {
                controller.enqueue({
                  type: "tool-call",
                  toolCallId: "tc_1",
                  toolName: "lookup",
                  input: JSON.stringify({ q: "status" }),
                });
                controller.enqueue({
                  type: "finish",
                  finishReason: { unified: "tool-calls", raw: "tool_calls" },
                  usage: ZERO_USAGE,
                });
              } else {
                controller.enqueue({ type: "text-start", id: "t1" });
                controller.enqueue({ type: "text-delta", id: "t1", delta: "All green." });
                controller.enqueue({ type: "text-end", id: "t1" });
                controller.enqueue({
                  type: "finish",
                  finishReason: { unified: "stop", raw: "stop" },
                  usage: ZERO_USAGE,
                });
              }
              controller.close();
            },
          }),
        };
      },
    });

    const response = streamAgentToUIMessageResponse({
      agent: harness.chatAgent,
      messages: [{ role: "user", content: "Check status" }],
      requestContext: createAgentRequestContext({ model: toolModel }),
      beforeStream: async (writer) => {
        writer.write({ type: "data-search-status", data: { status: "done" } });
        return {
          proceed: true,
          tools: {
            lookup: tool({
              description: "Lookup status",
              inputSchema: z.object({ q: z.string() }),
              execute: async ({ q }) => ({ q, ok: true }),
            }),
          },
          maxSteps: 3,
        };
      },
    });

    const body = await response.text();
    const startCount = (body.match(/"type":"start"/g) ?? []).length;
    expect(startCount).toBe(1);
    expect(body).toContain('"type":"data-search-status"');
    expect(body).toContain("All green.");
    expect(step).toBe(2);
  });

  it("streams plain text responses for knowledge-base agent", async () => {
    const harness = createSatyakiHarness({ enabled: false });
    const response = await streamAgentToTextResponse({
      agent: harness.knowledgeBaseAgent,
      messages: [{ role: "user", content: "Summarize page 4" }],
      requestContext: createAgentRequestContext({
        model: makeTextModel("Revenue was $4.2B [report.pdf, p. 4]."),
      }),
    });

    expect(await response.text()).toBe("Revenue was $4.2B [report.pdf, p. 4].");
  });
});
