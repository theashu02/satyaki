import type {
  GenerateImageRequest,
  ImageAspectRatio,
  ImageStreamEvent,
} from "@satyaki/types";
import { isRecord } from "../chat";

const VALID_ASPECT_RATIOS = new Set<string>(["1:1", "16:9", "9:16", "4:3", "3:4"]);

export interface ImageGenerationRunSummary {
  conversationId: string;
  assistantMessageId: string;
  prompt: string;
  aborted: boolean;
  imageUrl?: string;
  refinedPrompt?: string;
  error?: string;
  completedAt: number;
}

export interface ImageGenerationMutationVariables {
  conversationId: string;
  assistantMessageId: string;
  payload: GenerateImageRequest;
  signal: AbortSignal;
  onEvent: (event: ImageStreamEvent) => void;
}

function unwrapEventPayload(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  if ("data" in raw && isRecord(raw.data) && "stage" in raw.data) {
    return raw.data;
  }
  if ("data" in raw && typeof raw.data === "string") {
    try {
      return JSON.parse(raw.data);
    } catch {
      return raw.data;
    }
  }
  return raw;
}

export function parseImageStreamChunk(rawChunk: unknown): ImageStreamEvent {
  const candidate = unwrapEventPayload(rawChunk);
  if (!isRecord(candidate) || typeof candidate.id !== "string") {
    throw new TypeError("Image stream returned an invalid event frame.");
  }

  switch (candidate.stage) {
    case "refining":
      return { stage: "refining", id: candidate.id };
    case "generating":
      if (typeof candidate.refinedPrompt === "string") {
        return {
          stage: "generating",
          id: candidate.id,
          refinedPrompt: candidate.refinedPrompt,
        };
      }
      break;
    case "uploading":
      return { stage: "uploading", id: candidate.id };
    case "complete":
      if (
        typeof candidate.imageUrl === "string" &&
        typeof candidate.key === "string" &&
        typeof candidate.originalPrompt === "string" &&
        typeof candidate.refinedPrompt === "string"
      ) {
        return {
          stage: "complete",
          id: candidate.id,
          imageUrl: candidate.imageUrl,
          key: candidate.key,
          originalPrompt: candidate.originalPrompt,
          refinedPrompt: candidate.refinedPrompt,
          ...(typeof candidate.aspectRatio === "string" &&
          VALID_ASPECT_RATIOS.has(candidate.aspectRatio)
            ? { aspectRatio: candidate.aspectRatio as ImageAspectRatio }
            : {}),
          ...(typeof candidate.steps === "number"
            ? { steps: candidate.steps }
            : {}),
          ...(typeof candidate.seed === "number"
            ? { seed: candidate.seed }
            : {}),
          ...(typeof candidate.contentType === "string"
            ? { contentType: candidate.contentType }
            : {}),
          ...(typeof candidate.createdAt === "number"
            ? { createdAt: candidate.createdAt }
            : {}),
        };
      }
      break;
    case "error":
      if (typeof candidate.message === "string") {
        return {
          stage: "error",
          id: candidate.id,
          message: candidate.message,
        };
      }
      break;
  }

  throw new TypeError(
    `Unsupported or malformed image stream event "${String(candidate.stage)}"`,
  );
}
