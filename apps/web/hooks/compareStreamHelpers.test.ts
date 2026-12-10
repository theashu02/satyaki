import { describe, expect, test } from "bun:test";
import { CLOUDFLARE_FLUX_MODEL_ID } from "../lib/arena/constants";
import {
  buildImageGenerationPrompt,
  buildPendingAssistantMessage,
  resolveTurnTarget,
} from "./compareStreamHelpers";

describe("compareStreamHelpers", () => {
  test("resolveTurnTarget locks Create Image turns to single FLUX mode even when arena mode is selected", () => {
    const target = resolveTurnTarget({
      isImageTurn: true,
      responseMode: "arena",
      singleModelId: "model-a",
      arenaModels: ["model-a", "model-b", "model-c"],
    });

    expect(target.isArenaTurn).toBe(false);
    expect(target.singleModelId).toBe(CLOUDFLARE_FLUX_MODEL_ID);
    expect(target.modelsToRun).toEqual([CLOUDFLARE_FLUX_MODEL_ID]);
  });

  test("resolveTurnTarget preserves single and 3-model arena chat targets", () => {
    const singleTarget = resolveTurnTarget({
      isImageTurn: false,
      responseMode: "single",
      singleModelId: "model-a",
      arenaModels: ["model-a", "model-b", "model-c"],
    });
    expect(singleTarget.isArenaTurn).toBe(false);
    expect(singleTarget.singleModelId).toBe("model-a");
    expect(singleTarget.modelsToRun).toEqual(["model-a"]);

    const arenaTarget = resolveTurnTarget({
      isImageTurn: false,
      responseMode: "arena",
      singleModelId: "model-a",
      arenaModels: ["model-a", "model-b", "model-c"],
    });
    expect(arenaTarget.isArenaTurn).toBe(true);
    expect(arenaTarget.singleModelId).toBeUndefined();
    expect(arenaTarget.modelsToRun).toEqual(["model-a", "model-b", "model-c"]);
  });

  test("buildPendingAssistantMessage initializes image state only for Create Image turns", () => {
    const imageMsg = buildPendingAssistantMessage({
      id: "msg-img-1",
      prompt: "a cobalt glass vase",
      createdAt: 1000,
      selectedModel: "neon",
      composerMode: "chat",
      toolId: "create-images",
      isImageTurn: true,
      isArenaTurn: false,
      singleModelId: CLOUDFLARE_FLUX_MODEL_ID,
      aspectRatio: "16:9",
      parentImageId: "img-prev",
    });

    expect(imageMsg.isStreaming).toBe(true);
    expect(imageMsg.isArena).toBe(false);
    expect(imageMsg.toolId).toBe("create-images");
    expect(imageMsg.generatedImage).toEqual({
      id: "msg-img-1",
      originalPrompt: "a cobalt glass vase",
      refinedPrompt: null,
      stage: "refining",
      imageUrl: null,
      key: null,
      error: null,
      aspectRatio: "16:9",
      parentImageId: "img-prev",
      sourceAttachmentName: undefined,
    });

    const chatMsg = buildPendingAssistantMessage({
      id: "msg-chat-1",
      prompt: "hello",
      createdAt: 1001,
      selectedModel: "neon",
      composerMode: "chat",
      toolId: null,
      isImageTurn: false,
      isArenaTurn: true,
      singleModelId: undefined,
    });

    expect(chatMsg.generatedImage).toBeUndefined();
    expect(chatMsg.isArena).toBe(true);
  });

  test("buildImageGenerationPrompt preserves follow-up context and uploaded image edits", () => {
    expect(
      buildImageGenerationPrompt({ prompt: "  a ceramic mug on wood  " }),
    ).toBe("a ceramic mug on wood");

    expect(
      buildImageGenerationPrompt({
        prompt: "make the background blue",
        previousImage: {
          id: "img-1",
          originalPrompt: "a white ceramic mug",
          refinedPrompt: "A crisp ceramic coffee mug on a sunny oak desk",
          stage: "complete",
          imageUrl: "http://localhost:9000/generated-images/test.jpg",
          key: "generations/test.jpg",
          error: null,
        },
      }),
    ).toContain("A crisp ceramic coffee mug on a sunny oak desk");

    expect(
      buildImageGenerationPrompt({
        prompt: "turn into neon noir poster",
        attachments: [
          {
            id: "att-1",
            name: "portrait.png",
            size: 1024,
            mimeType: "image/png",
            previewUrl: "blob:http://localhost/1",
          },
        ],
      }),
    ).toContain("portrait.png");
  });
});
