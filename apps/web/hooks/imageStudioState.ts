import type {
  ImageAspectRatio,
  ImageEditHistoryTurn,
  ImageGenerationStage,
  ImageStreamEvent,
} from "@satyaki/types";

export type ImageStudioCategory =
  | "featured"
  | "restyle"
  | "design"
  | "visualise"
  | "creators";

export interface AttachedImageAsset {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64: string;
  previewUrl: string;
}

export interface ImageStudioRequestSnapshot {
  prompt: string;
  displayPrompt: string;
  aspectRatio: ImageAspectRatio;
  isEdit: boolean;
  uploadedImage?: AttachedImageAsset | null;
  sourceTurnId?: string | null;
  sourceImageUrl?: string | null;
  previousInteractionId?: string;
  presetHandle?: string | null;
}

export interface ImageStudioTurn {
  id: string;
  request: ImageStudioRequestSnapshot;
  stage: ImageGenerationStage;
  refinedPrompt: string | null;
  imageUrl: string | null;
  key: string | null;
  interactionId?: string;
  modelLabel: string;
  error: string | null;
  feedback: "up" | "down" | null;
  createdAt: number;
}

export interface ImageStudioState {
  draft: string;
  aspectRatio: ImageAspectRatio;
  category: ImageStudioCategory;
  selectedPresetId: string;
  activeStyleHandle: string | null;
  activeStylePromptPrefix: string | null;
  attachedImage: AttachedImageAsset | null;
  turns: ImageStudioTurn[];
  activeEditTurnId: string | null;
  freshGenerationLocked: boolean;
  validationError: string | null;
}

export const INITIAL_IMAGE_STUDIO_STATE: ImageStudioState = {
  draft: "",
  aspectRatio: "1:1",
  category: "featured",
  selectedPresetId: "start",
  activeStyleHandle: null,
  activeStylePromptPrefix: null,
  attachedImage: null,
  turns: [],
  activeEditTurnId: null,
  freshGenerationLocked: false,
  validationError: null,
};

export function findActiveEditTargetTurn(
  state: Pick<
    ImageStudioState,
    "turns" | "activeEditTurnId" | "freshGenerationLocked"
  >,
): ImageStudioTurn | null {
  if (state.freshGenerationLocked) {
    return null;
  }

  if (state.activeEditTurnId) {
    const selected = state.turns.find(
      (turn) =>
        turn.id === state.activeEditTurnId &&
        turn.stage === "complete" &&
        turn.imageUrl !== null,
    );
    if (selected) return selected;
  }

  for (let i = state.turns.length - 1; i >= 0; i -= 1) {
    const turn = state.turns[i];
    if (turn && turn.stage === "complete" && turn.imageUrl !== null) {
      return turn;
    }
  }

  return null;
}

export function buildConversationEditHistory(
  turns: readonly ImageStudioTurn[],
  upToTurnId?: string,
): ImageEditHistoryTurn[] {
  const history: ImageEditHistoryTurn[] = [];
  for (const turn of turns) {
    if (upToTurnId && turn.id === upToTurnId) break;
    if (turn.stage !== "complete") continue;
    history.push({ role: "user", prompt: turn.request.prompt });
    history.push({ role: "model", imageUrl: turn.imageUrl });
  }
  return history;
}

export function composeEffectivePrompt(params: {
  rawPrompt: string;
  styleHandle?: string | null;
  styleInstruction?: string | null;
}): string {
  const trimmed = params.rawPrompt.trim();
  if (!trimmed) return "";
  if (
    params.styleInstruction &&
    (!params.styleHandle || trimmed.includes(params.styleHandle))
  ) {
    return `${trimmed}. Style direction: ${params.styleInstruction}`;
  }
  if (params.styleInstruction) {
    return `${trimmed} — ${params.styleInstruction}`;
  }
  return trimmed;
}

export function buildTurnFromSubmission(params: {
  state: ImageStudioState;
  turnId: string;
  now: number;
  overridePrompt?: string;
  overrideSourceTurnId?: string | null;
}): ImageStudioTurn {
  const { state, turnId, now, overridePrompt, overrideSourceTurnId } = params;
  const rawPrompt = (overridePrompt ?? state.draft).trim();
  const explicitTarget =
    overrideSourceTurnId !== undefined
      ? overrideSourceTurnId
        ? (state.turns.find(
            (turn) =>
              turn.id === overrideSourceTurnId &&
              turn.stage === "complete" &&
              turn.imageUrl !== null,
          ) ?? null)
        : null
      : findActiveEditTargetTurn(state);

  const attached = state.attachedImage;
  const isEdit = Boolean(attached || explicitTarget);
  const effectivePrompt = composeEffectivePrompt({
    rawPrompt,
    styleHandle: state.activeStyleHandle,
    styleInstruction: state.activeStylePromptPrefix,
  });

  return {
    id: turnId,
    request: {
      prompt: rawPrompt,
      displayPrompt: rawPrompt,
      aspectRatio: state.aspectRatio,
      isEdit,
      uploadedImage: attached,
      sourceTurnId: !attached && explicitTarget ? explicitTarget.id : null,
      sourceImageUrl:
        !attached && explicitTarget ? explicitTarget.imageUrl : null,
      previousInteractionId:
        !attached && explicitTarget
          ? explicitTarget.interactionId
          : undefined,
      presetHandle: state.activeStyleHandle,
    },
    stage: "refining",
    refinedPrompt: effectivePrompt !== rawPrompt ? effectivePrompt : null,
    imageUrl: null,
    key: null,
    modelLabel: isEdit ? "Nano Banana 3 (Edit)" : "FLUX.1 Schnell",
    error: null,
    feedback: null,
    createdAt: now,
  };
}

export type ImageStudioAction =
  | { type: "SET_DRAFT"; draft: string }
  | { type: "SET_ASPECT_RATIO"; aspectRatio: ImageAspectRatio }
  | { type: "SET_CATEGORY"; category: ImageStudioCategory }
  | {
      type: "SELECT_PRESET";
      presetId: string;
      styleHandle: string | null;
      styleInstruction: string | null;
      suggestedDraft?: string;
    }
  | { type: "CLEAR_STYLE" }
  | { type: "SET_ATTACHED_IMAGE"; image: AttachedImageAsset | null }
  | { type: "SET_VALIDATION_ERROR"; error: string | null }
  | { type: "SELECT_EDIT_TARGET"; turnId: string }
  | { type: "CLEAR_EDIT_TARGET" }
  | { type: "SUBMIT_TURN"; turn: ImageStudioTurn; keepAttachment?: boolean }
  | { type: "RETRY_TURN"; turnId: string; newTurn: ImageStudioTurn }
  | { type: "APPLY_STREAM_EVENT"; turnId: string; event: ImageStreamEvent }
  | {
      type: "APPLY_EDIT_SUCCESS";
      turnId: string;
      imageUrl: string;
      modelLabel: string;
      interactionId?: string;
      refinedPrompt?: string | null;
    }
  | { type: "APPLY_ERROR"; turnId: string; message: string }
  | { type: "ABORT_TURN"; turnId: string }
  | { type: "TOGGLE_FEEDBACK"; turnId: string; feedback: "up" | "down" }
  | { type: "RESET_STUDIO" };

export function imageStudioReducer(
  state: ImageStudioState,
  action: ImageStudioAction,
): ImageStudioState {
  switch (action.type) {
    case "SET_DRAFT":
      return {
        ...state,
        draft: action.draft,
        validationError: state.validationError ? null : state.validationError,
      };

    case "SET_ASPECT_RATIO":
      return { ...state, aspectRatio: action.aspectRatio };

    case "SET_CATEGORY":
      return { ...state, category: action.category };

    case "SELECT_PRESET":
      return {
        ...state,
        selectedPresetId: action.presetId,
        activeStyleHandle: action.styleHandle,
        activeStylePromptPrefix: action.styleInstruction,
        draft:
          action.suggestedDraft !== undefined
            ? action.suggestedDraft
            : state.draft,
        validationError: null,
      };

    case "CLEAR_STYLE":
      return {
        ...state,
        selectedPresetId: "start",
        activeStyleHandle: null,
        activeStylePromptPrefix: null,
      };

    case "SET_ATTACHED_IMAGE":
      return {
        ...state,
        attachedImage: action.image,
        validationError: null,
      };

    case "SET_VALIDATION_ERROR":
      return { ...state, validationError: action.error };

    case "SELECT_EDIT_TARGET":
      return {
        ...state,
        activeEditTurnId: action.turnId,
        attachedImage: null,
        freshGenerationLocked: false,
      };

    case "CLEAR_EDIT_TARGET":
      return {
        ...state,
        activeEditTurnId: null,
        freshGenerationLocked: true,
      };

    case "SUBMIT_TURN":
      return {
        ...state,
        draft: "",
        attachedImage: action.keepAttachment ? state.attachedImage : null,
        validationError: null,
        freshGenerationLocked: false,
        turns: [...state.turns, action.turn],
      };

    case "RETRY_TURN":
      return {
        ...state,
        validationError: null,
        turns: state.turns.map((turn) =>
          turn.id === action.turnId ? action.newTurn : turn,
        ),
      };

    case "APPLY_STREAM_EVENT": {
      const { turnId, event } = action;
      const failedTurn = state.turns.find((turn) => turn.id === turnId);
      const nextTurns = state.turns.map((turn) => {
        if (turn.id !== turnId) return turn;
        switch (event.stage) {
          case "refining":
            return { ...turn, stage: "refining" as const };
          case "generating":
            return {
              ...turn,
              stage: "generating" as const,
              refinedPrompt: event.refinedPrompt,
            };
          case "uploading":
            return { ...turn, stage: "uploading" as const };
          case "complete":
            return {
              ...turn,
              stage: "complete" as const,
              imageUrl: event.imageUrl,
              key: event.key,
              refinedPrompt: event.refinedPrompt,
              error: null,
            };
          case "error":
            return {
              ...turn,
              stage: "error" as const,
              error: event.message,
            };
        }
      });

      if (event.stage === "error") {
        return {
          ...state,
          turns: nextTurns,
          draft:
            state.draft.trim() === "" && failedTurn
              ? failedTurn.request.prompt
              : state.draft,
          attachedImage:
            state.attachedImage === null && failedTurn?.request.uploadedImage
              ? failedTurn.request.uploadedImage
              : state.attachedImage,
        };
      }

      if (event.stage === "complete") {
        return {
          ...state,
          turns: nextTurns,
          activeEditTurnId: turnId,
          freshGenerationLocked: false,
        };
      }

      return { ...state, turns: nextTurns };
    }

    case "APPLY_EDIT_SUCCESS":
      return {
        ...state,
        activeEditTurnId: action.turnId,
        freshGenerationLocked: false,
        turns: state.turns.map((turn) =>
          turn.id === action.turnId
            ? {
                ...turn,
                stage: "complete",
                imageUrl: action.imageUrl,
                modelLabel: action.modelLabel,
                interactionId: action.interactionId,
                refinedPrompt: action.refinedPrompt ?? turn.refinedPrompt,
                error: null,
              }
            : turn,
        ),
      };

    case "APPLY_ERROR": {
      const failedTurn = state.turns.find((turn) => turn.id === action.turnId);
      return {
        ...state,
        draft:
          state.draft.trim() === "" && failedTurn
            ? failedTurn.request.prompt
            : state.draft,
        attachedImage:
          state.attachedImage === null && failedTurn?.request.uploadedImage
            ? failedTurn.request.uploadedImage
            : state.attachedImage,
        turns: state.turns.map((turn) =>
          turn.id === action.turnId
            ? { ...turn, stage: "error", error: action.message }
            : turn,
        ),
      };
    }

    case "ABORT_TURN": {
      const abortedTurn = state.turns.find((turn) => turn.id === action.turnId);
      return {
        ...state,
        draft:
          state.draft.trim() === "" && abortedTurn
            ? abortedTurn.request.prompt
            : state.draft,
        attachedImage:
          state.attachedImage === null && abortedTurn?.request.uploadedImage
            ? abortedTurn.request.uploadedImage
            : state.attachedImage,
        turns: state.turns.map((turn) =>
          turn.id === action.turnId && turn.stage !== "complete"
            ? { ...turn, stage: "error", error: "Generation stopped." }
            : turn,
        ),
      };
    }

    case "TOGGLE_FEEDBACK":
      return {
        ...state,
        turns: state.turns.map((turn) =>
          turn.id === action.turnId
            ? {
                ...turn,
                feedback:
                  turn.feedback === action.feedback ? null : action.feedback,
              }
            : turn,
        ),
      };

    case "RESET_STUDIO":
      return {
        ...INITIAL_IMAGE_STUDIO_STATE,
        category: state.category,
        aspectRatio: state.aspectRatio,
      };
  }
}
