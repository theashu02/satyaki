import { describe, expect, it } from "bun:test";
import { MockLanguageModelV4 } from "ai/test";
import { runImageAgentStream } from "./agent.js";

const SAMPLE_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03, 0x04,
]);

const ZERO_USAGE = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: {
    total: 10,
    text: 10,
    reasoning: undefined,
  },
};

function createToolThenTextModel(params: {
  toolName: "generateImage" | "editImage";
  input: Record<string, unknown>;
  finalText: string;
}) {
  let step = 0;
  return new MockLanguageModelV4({
    doStream: async () => {
      step += 1;
      if (step === 1) {
        return {
          stream: new ReadableStream({
            start(controller) {
              controller.enqueue({
                type: "tool-call",
                toolCallId: `call_${step}`,
                toolName: params.toolName,
                input: JSON.stringify(params.input),
              });
              controller.enqueue({
                type: "finish",
                finishReason: { unified: "tool-calls", raw: "tool_calls" },
                usage: ZERO_USAGE,
              });
              controller.close();
            },
          }),
        };
      }
      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "text-start", id: "txt" });
            controller.enqueue({
              type: "text-delta",
              id: "txt",
              delta: params.finalText,
            });
            controller.enqueue({ type: "text-end", id: "txt" });
            controller.enqueue({
              type: "finish",
              finishReason: { unified: "stop", raw: "stop" },
              usage: ZERO_USAGE,
            });
            controller.close();
          },
        }),
      };
    },
  });
}

describe("runImageAgentStream", () => {
  it("runs generateImage and editImage tool calls cleanly", async () => {
    let latest: { bytes: Uint8Array; contentType?: string } | null = null;
    const seenActions: Array<{ action: string; hasRef: boolean }> = [];

    const genStream = runImageAgentStream({
      messages: [{ role: "user", content: "draw a fox" }],
      hasLatestImage: false,
      model: createToolThenTextModel({
        toolName: "generateImage",
        input: { prompt: "a red fox in snow" },
        finalText: "Generated your fox.",
      }),
      generate: async (_prompt, opts) => {
        seenActions.push({
          action: "generated",
          hasRef: Boolean(opts?.referenceImage),
        });
        return { buffer: SAMPLE_PNG, contentType: "image/png", ext: "png" };
      },
      loadLatestImage: async () => latest,
      saveImage: async (asset) => {
        latest = { bytes: asset.buffer, contentType: asset.contentType };
        return {
          imageId: "img-1",
          imageKey: "session/img-1.png",
          imageUrl: "https://cdn.example.com/img-1.png",
        };
      },
    });
    const genText = await genStream.text();
    expect(genText).toContain('"status":"generated"');
    expect(seenActions[0]).toEqual({ action: "generated", hasRef: false });

    const editStream = runImageAgentStream({
      messages: [{ role: "user", content: "add a scarf" }],
      hasLatestImage: true,
      model: createToolThenTextModel({
        toolName: "editImage",
        input: { editPrompt: "add a blue scarf" },
        finalText: "Added a blue scarf.",
      }),
      generate: async (_prompt, opts) => {
        seenActions.push({
          action: "edited",
          hasRef: Boolean(opts?.referenceImage),
        });
        return { buffer: SAMPLE_PNG, contentType: "image/png", ext: "png" };
      },
      loadLatestImage: async () => latest,
      saveImage: async (asset) => {
        latest = { bytes: asset.buffer, contentType: asset.contentType };
        return {
          imageId: "img-2",
          imageKey: "session/img-2.png",
          imageUrl: "https://cdn.example.com/img-2.png",
        };
      },
    });
    const editText = await editStream.text();
    expect(editText).toContain('"status":"edited"');
    expect(seenActions[1]).toEqual({ action: "edited", hasRef: true });
  });

  it("returns an error when editImage runs before any image exists", async () => {
    const stream = runImageAgentStream({
      messages: [{ role: "user", content: "make it brighter" }],
      hasLatestImage: false,
      model: createToolThenTextModel({
        toolName: "editImage",
        input: { editPrompt: "make it brighter" },
        finalText: "Tell me what to generate first.",
      }),
      loadLatestImage: async () => null,
      saveImage: async () => {
        throw new Error("should not save");
      },
    });
    const body = await stream.text();
    expect(body).toContain("No previous image found to edit");
  });
});
