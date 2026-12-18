import { expect, it } from "bun:test";
import { MockLanguageModelV4 } from "ai/test";
import { streamChatResponse } from "./stream-response.js";

it("streams model text through the provider interface with no network dependency", async () => {
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "text-start", id: "t" });
          controller.enqueue({ type: "text-delta", id: "t", delta: "hello" });
          controller.enqueue({ type: "text-end", id: "t" });
          controller.close();
        },
      }),
    }),
  });
  const text: string[] = [];
  for await (const part of streamChatResponse({
    model,
    prompt: "test",
    maxOutputTokens: 10,
    signal: new AbortController().signal,
  })) {
    if (part.type === "text-delta") text.push(part.text);
  }
  expect(text).toEqual(["hello"]);
  expect(model.doStreamCalls).toHaveLength(1);
});

it.each([false, true])(
  "retries a transient stream failure only before output (started=%p)",
  async (started) => {
    let attempts = 0;
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: new ReadableStream({
          start(controller) {
            attempts++;
            if (started || attempts > 1) {
              controller.enqueue({ type: "text-start", id: "t" });
              controller.enqueue({
                type: "text-delta",
                id: "t",
                delta: "hello",
              });
              controller.enqueue({ type: "text-end", id: "t" });
            }
            if (attempts === 1) {
              controller.enqueue({
                type: "error",
                error: Object.assign(new Error("temporarily rate-limited"), {
                  statusCode: 429,
                }),
              });
            }
            controller.close();
          },
        }),
      }),
    });
    const text: string[] = [];
    let errors = 0;
    for await (const part of streamChatResponse({
      model,
      prompt: "test",
      maxOutputTokens: 10,
      signal: new AbortController().signal,
      toolPolicy: {
        tools: {},
        maxSteps: 2,
        requireFirstTool: false,
        repairName: () => null,
      },
    })) {
      if (part.type === "text-delta") text.push(part.text);
      if (part.type === "error") errors++;
    }
    expect(text).toEqual(["hello"]);
    expect(attempts).toBe(started ? 1 : 2);
    expect(errors).toBe(started ? 1 : 0);
  },
);

it("retries a transient empty-response error before output even without toolPolicy", async () => {
  let attempts = 0;
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          attempts++;
          if (attempts === 1) {
            controller.enqueue({
              type: "error",
              error: new Error("Provider returned an empty response"),
            });
          } else {
            controller.enqueue({ type: "text-start", id: "t" });
            controller.enqueue({
              type: "text-delta",
              id: "t",
              delta: "Synthesized research summary",
            });
            controller.enqueue({ type: "text-end", id: "t" });
          }
          controller.close();
        },
      }),
    }),
  });

  const chunks: string[] = [];
  for await (const part of streamChatResponse({
    model,
    prompt: "llm inference engine optimization",
    maxOutputTokens: 256,
    signal: new AbortController().signal,
  })) {
    if (part.type === "text-delta") chunks.push(part.text);
  }

  expect(attempts).toBe(2);
  expect(chunks).toEqual(["Synthesized research summary"]);
});
