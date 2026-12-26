import { describe, expect, it } from "bun:test";
import { MockLanguageModelV4 } from "ai/test";
import { PROMPT_REFINER_PRESETS, refinePrompt } from "./index.js";

function createTextMock(output: string) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: output }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: {
          total: 10,
          noCache: 10,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: {
          total: 12,
          text: 12,
          reasoning: undefined,
        },
      },
      warnings: [],
    }),
  });
}

describe("refinePrompt", () => {
  it("refines with a preset and strips fences/quotes", async () => {
    const model = createTextMock(
      '```text\n"Sunlit cedar cabin on a snowy alpine ridge"\n```',
    );

    const refined = await refinePrompt({
      prompt: "  cabin in snow  ",
      preset: "image-generate",
      context: "Target aspect ratio: 16:9.",
      model,
    });

    expect(refined).toBe("Sunlit cedar cabin on a snowy alpine ridge");
    const systemMsg = model.doGenerateCalls[0]?.prompt.find(
      (part) => part.role === "system",
    );
    expect(systemMsg?.content).toBe(PROMPT_REFINER_PRESETS["image-generate"]);
  });

  it("supports the knowledge-base preset", async () => {
    const model = createTextMock("Q3 2026 enterprise refund policy");

    const refined = await refinePrompt({
      prompt: "refunds?",
      preset: "knowledge-base",
      context: "Policy Handbook 2026",
      model,
    });
    expect(refined).toBe("Q3 2026 enterprise refund policy");

    const systemMsg = model.doGenerateCalls[0]?.prompt.find(
      (part) => part.role === "system",
    );
    expect(systemMsg?.content).toBe(PROMPT_REFINER_PRESETS["knowledge-base"]);
  });

  it("falls back to the trimmed prompt on error and rethrows aborts", async () => {
    const failingModel = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error("provider unavailable");
      },
    });
    expect(
      await refinePrompt({
        prompt: "  make the sky orange  ",
        preset: "image-edit",
        model: failingModel,
      }),
    ).toBe("make the sky orange");

    const controller = new AbortController();
    controller.abort(new DOMException("Cancelled", "AbortError"));
    await expect(
      refinePrompt({
        prompt: "sunset",
        model: createTextMock("unused"),
        abortSignal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});
