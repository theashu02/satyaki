import { CLOUDFLARE_FLUX_MODEL_ID } from "@/lib/arena/constants";
import type { ResponseMode } from "@/store/arenaConfigSlice";
import type { ArenaStreamState } from "@/store/arenaStreamSlice";
import type {
  GeminiComposerMode,
  GeminiGem,
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiModelId,
  GeminiToolId,
} from "@/types/gemini";

export function getStreamErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The compare request failed";
}

export function createPendingImageState(
  id: string,
  originalPrompt: string,
): GeminiGeneratedImage {
  return {
    id,
    originalPrompt,
    refinedPrompt: null,
    stage: "refining",
    imageUrl: null,
    key: null,
    error: null,
  };
}

export interface TurnTarget {
  isArenaTurn: boolean;
  modelsToRun: string[];
  singleModelId: string | undefined;
}

/** Resolves single-model, 3-model arena, or single-model image generation target configuration. */
export function resolveTurnTarget(params: {
  isImageTurn: boolean;
  responseMode: ResponseMode;
  singleModelId: string;
  arenaModels: readonly string[];
}): TurnTarget {
  const { isImageTurn, responseMode, singleModelId, arenaModels } = params;
  const isArenaTurn = !isImageTurn && responseMode === "arena";
  const resolvedSingle = isImageTurn ? CLOUDFLARE_FLUX_MODEL_ID : singleModelId;
  return {
    isArenaTurn,
    modelsToRun: isArenaTurn ? [...arenaModels] : [resolvedSingle],
    singleModelId: isArenaTurn ? undefined : resolvedSingle,
  };
}

export function buildPendingAssistantMessage(params: {
  id: string;
  prompt: string;
  createdAt: number;
  selectedModel: GeminiModelId;
  composerMode: GeminiComposerMode;
  toolId: GeminiToolId | null;
  isImageTurn: boolean;
  isArenaTurn: boolean;
  singleModelId: string | undefined;
}): GeminiMessage {
  return {
    id: params.id,
    role: "assistant",
    content: "",
    createdAt: params.createdAt,
    modelId: params.selectedModel,
    composerMode: params.composerMode,
    toolId: params.toolId,
    isStreaming: true,
    isArena: params.isArenaTurn,
    singleModelId: params.singleModelId,
    generatedImage: params.isImageTurn
      ? createPendingImageState(params.id, params.prompt)
      : undefined,
  };
}

export function buildPromptWithContext(params: {
  userContent: string;
  activeGem: GeminiGem | null | undefined;
  customInstructions: string;
  toolUsed: GeminiToolId | null;
}): string {
  const instructions = params.customInstructions.trim();
  return [
    params.activeGem
      ? `[Persona: ${params.activeGem.name}] ${params.activeGem.instruction}`
      : "",
    instructions ? `[User instructions]: ${instructions}` : "",
    params.toolUsed ? `[Preferred tool focus: ${params.toolUsed}]` : "",
    params.userContent,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function selectArenaWinningContent(
  modelsToRun: readonly string[],
  arenaState: ArenaStreamState,
): string {
  const winnerId = arenaState.judge.verdict?.winnerModel;
  return (
    (winnerId ? arenaState.byModel[winnerId]?.text : undefined) ||
    modelsToRun
      .map((id) => arenaState.byModel[id]?.text)
      .find((text) => Boolean(text && text.trim())) ||
    "Stream stopped before a response completed."
  );
}
