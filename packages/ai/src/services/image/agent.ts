import { tool, type LanguageModel, type ModelMessage } from "ai";
import { z } from "zod";
import type { ImageAspectRatio } from "@satyaki/types";
import { sanitizeProviderError } from "../../common/errors/sanitize-provider-error.js";
import {
  createAgentRequestContext,
  getDefaultHarness,
  streamAgentToUIMessageResponse,
  type SatyakiHarness,
} from "../../mastra/index.js";
import { DEFAULT_CHAT_MODEL } from "../openrouter/index.js";
import { PROMPT_REFINER_PRESETS } from "../prompt-refiner/index.js";
import { runFlux2, type Flux2Result } from "./flux.js";

const ASPECT_RATIO_ZOD = z.enum(["1:1", "16:9", "9:16", "4:3", "3:4"]);

const BASE_SYSTEM_PROMPT = `You are a creative AI image generation and editing assistant.
- Call generateImage for a brand-new image. Write its \`prompt\` directly using this guide: ${PROMPT_REFINER_PRESETS["image-generate"]}
- Call editImage to modify, add to, remove from, or restyle the previous image. Write its \`editPrompt\` directly using this guide: ${PROMPT_REFINER_PRESETS["image-edit"]}
- After a tool completes, briefly tell the user what was generated or edited.`;

export interface SavedImageAsset extends Flux2Result {
  originalPrompt: string;
  refinedPrompt: string;
  aspectRatio: ImageAspectRatio;
  action: "generated" | "edited";
}

export interface StoredImageHandle {
  imageId: string;
  imageKey: string;
  imageUrl: string;
}

export interface RunImageAgentStreamInput {
  messages: ModelMessage[];
  hasLatestImage: boolean;
  lastImagePrompt?: string | null;
  aspectRatio?: ImageAspectRatio;
  loadLatestImage: () => Promise<{
    bytes: Uint8Array;
    contentType?: string;
  } | null>;
  saveImage: (asset: SavedImageAsset) => Promise<StoredImageHandle>;
  model?: LanguageModel;
  harness?: SatyakiHarness;
  generate?: typeof runFlux2;
  abortSignal?: AbortSignal;
  headers?: HeadersInit;
  onFinish?: (event: { text: string }) => Promise<void> | void;
}

function buildSystemPrompt(
  hasLatestImage: boolean,
  lastImagePrompt?: string | null,
): string {
  if (!hasLatestImage) {
    return `${BASE_SYSTEM_PROMPT}\nSession state: No image has been generated yet in this session; call generateImage first.`;
  }
  const promptNote = lastImagePrompt
    ? ` Most recent image prompt: "${lastImagePrompt}".`
    : "";
  return `${BASE_SYSTEM_PROMPT}\nSession state: A previously generated image is stored and ready to edit via editImage.${promptNote}`;
}

export function runImageAgentStream(
  input: RunImageAgentStreamInput,
): Response {
  const {
    messages,
    aspectRatio,
    loadLatestImage,
    saveImage,
    model,
    harness,
    generate = runFlux2,
    abortSignal,
    headers,
    onFinish,
  } = input;

  let hasLatestImage = input.hasLatestImage;
  let lastImagePrompt = input.lastImagePrompt ?? null;

  const runTool = async (params: {
    action: "generated" | "edited";
    prompt: string;
    aspectRatio?: ImageAspectRatio;
    useReference?: boolean;
  }) => {
    try {
      const existing = params.useReference ? await loadLatestImage() : null;
      if (params.useReference && !existing) {
        return {
          status: "error" as const,
          error: "Previous image could not be loaded.",
        };
      }

      const targetRatio = params.aspectRatio ?? aspectRatio ?? "1:1";
      const result = await generate(params.prompt, {
        ...(existing
          ? {
              referenceImage: existing.bytes,
              referenceContentType: existing.contentType,
            }
          : {}),
        aspectRatio: targetRatio,
        abortSignal,
      });
      const saved = await saveImage({
        ...result,
        originalPrompt: params.prompt,
        refinedPrompt: params.prompt,
        aspectRatio: targetRatio,
        action: params.action,
      });

      hasLatestImage = true;
      lastImagePrompt = params.prompt;

      return {
        status: params.action,
        imageId: saved.imageId,
        imageKey: saved.imageKey,
        imageUrl: saved.imageUrl,
        promptUsed: params.prompt,
        aspectRatio: targetRatio,
      };
    } catch (error) {
      if (abortSignal?.aborted) throw error;
      return {
        status: "error" as const,
        error: sanitizeProviderError(
          error,
          params.action === "generated"
            ? "Image generation failed."
            : "Image editing failed.",
        ),
      };
    }
  };

  const activeHarness = harness ?? getDefaultHarness();

  return streamAgentToUIMessageResponse({
    agent: activeHarness.imageAgent,
    messages,
    requestContext: createAgentRequestContext({
      model,
      modelId: DEFAULT_CHAT_MODEL,
      disableReasoning: true,
      instructions: buildSystemPrompt(hasLatestImage, lastImagePrompt),
    }),
    toolsetName: "image",
    maxSteps: 5,
    abortSignal,
    headers,
    onFinish,
    errorFallback: "Image generation failed.",
    tools: {
      generateImage: tool({
        description: "Generate a brand-new image from a detailed visual prompt.",
        inputSchema: z.object({
          prompt: z
            .string()
            .min(1)
            .describe("Detailed FLUX.2 visual description of the image to generate."),
          aspectRatio: ASPECT_RATIO_ZOD.optional().describe(
            "Optional aspect ratio override (1:1, 16:9, 9:16, 4:3, 3:4).",
          ),
        }),
        execute: ({ prompt, aspectRatio: toolAspectRatio }) =>
          runTool({
            action: "generated",
            prompt,
            aspectRatio: toolAspectRatio,
          }),
      }),

      editImage: tool({
        description:
          "Edit the most recently generated image in this chat session using follow-up instructions.",
        inputSchema: z.object({
          editPrompt: z
            .string()
            .min(1)
            .describe(
              "Clear FLUX.2 instruction describing what to change in the existing image.",
            ),
          aspectRatio: ASPECT_RATIO_ZOD.optional().describe(
            "Optional aspect ratio override for the edited image.",
          ),
        }),
        execute: async ({ editPrompt, aspectRatio: toolAspectRatio }) => {
          if (!hasLatestImage) {
            return {
              status: "error" as const,
              error:
                "No previous image found to edit. Ask the user what they want to generate first.",
            };
          }
          return runTool({
            action: "edited",
            prompt: editPrompt,
            aspectRatio: toolAspectRatio,
            useReference: true,
          });
        },
      }),
    },
  });
}
