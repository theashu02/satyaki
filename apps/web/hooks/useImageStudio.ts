"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import type { ImageAspectRatio } from "@satyaki/types";
import { createEntityId } from "@/lib/gemini/asyncUtils";
import {
  useImageEditMutation,
  useImageGenerateMutation,
} from "./queries/images";
import {
  buildConversationEditHistory,
  buildTurnFromSubmission,
  composeEffectivePrompt,
  findActiveEditTargetTurn,
  imageStudioReducer,
  INITIAL_IMAGE_STUDIO_STATE,
  type AttachedImageAsset,
  type ImageStudioCategory,
  type ImageStudioTurn,
} from "./imageStudioState";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIndex = result.indexOf(",");
      if (commaIndex === -1) {
        reject(new Error("Could not decode the selected image file."));
        return;
      }
      resolve(result.slice(commaIndex + 1));
    };
    reader.onerror = () => reject(new Error("Failed to read the image file."));
    reader.readAsDataURL(file);
  });
}

export function useImageStudio() {
  const [state, dispatch] = useReducer(
    imageStudioReducer,
    INITIAL_IMAGE_STUDIO_STATE,
  );
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  const activeControllerRef = useRef<{
    turnId: string;
    controller: AbortController;
  } | null>(null);
  const createdUrlsRef = useRef<Set<string>>(new Set());
  const uploadTokenRef = useRef(0);

  const { mutateAsync: generateImageAsync, isPending: isGeneratePending } =
    useImageGenerateMutation();
  const { mutateAsync: editImageAsync, isPending: isEditPending } =
    useImageEditMutation();

  const revokeAllTrackedUrls = useCallback(() => {
    for (const url of createdUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    createdUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      activeControllerRef.current?.controller.abort();
      activeControllerRef.current = null;
      revokeAllTrackedUrls();
    };
  }, [revokeAllTrackedUrls]);

  const activeEditTarget = useMemo(
    () => findActiveEditTargetTurn(state),
    [state],
  );

  const isBusy =
    isGeneratePending ||
    isEditPending ||
    state.turns.some(
      (turn) =>
        turn.stage === "refining" ||
        turn.stage === "generating" ||
        turn.stage === "uploading",
    );

  const setDraft = useCallback((draft: string) => {
    dispatch({ type: "SET_DRAFT", draft });
  }, []);

  const setAspectRatio = useCallback((aspectRatio: ImageAspectRatio) => {
    dispatch({ type: "SET_ASPECT_RATIO", aspectRatio });
  }, []);

  const setCategory = useCallback((category: ImageStudioCategory) => {
    dispatch({ type: "SET_CATEGORY", category });
  }, []);

  const selectPreset = useCallback(
    (params: {
      presetId: string;
      styleHandle: string | null;
      styleInstruction: string | null;
      suggestedDraft?: string;
    }) => {
      dispatch({ type: "SELECT_PRESET", ...params });
    },
    [],
  );

  const clearStyle = useCallback(() => {
    dispatch({ type: "CLEAR_STYLE" });
  }, []);

  const attachFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      dispatch({
        type: "SET_VALIDATION_ERROR",
        error: "Please attach a PNG, JPEG, or WebP image.",
      });
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      dispatch({
        type: "SET_VALIDATION_ERROR",
        error: "Attached images must be 10 MB or smaller.",
      });
      return;
    }

    const token = ++uploadTokenRef.current;
    try {
      const base64 = await readFileAsBase64(file);
      if (uploadTokenRef.current !== token) return;

      const previewUrl = URL.createObjectURL(file);
      createdUrlsRef.current.add(previewUrl);

      const asset: AttachedImageAsset = {
        id: createEntityId("img-att"),
        name: file.name,
        mimeType: file.type,
        size: file.size,
        base64,
        previewUrl,
      };
      dispatch({ type: "SET_ATTACHED_IMAGE", image: asset });
    } catch (error) {
      if (uploadTokenRef.current !== token) return;
      dispatch({
        type: "SET_VALIDATION_ERROR",
        error:
          error instanceof Error
            ? error.message
            : "Could not load the selected image.",
      });
    }
  }, []);

  const removeAttachment = useCallback(() => {
    uploadTokenRef.current += 1;
    dispatch({ type: "SET_ATTACHED_IMAGE", image: null });
  }, []);

  const selectEditTarget = useCallback((turnId: string) => {
    dispatch({ type: "SELECT_EDIT_TARGET", turnId });
  }, []);

  const clearEditTarget = useCallback(() => {
    dispatch({ type: "CLEAR_EDIT_TARGET" });
  }, []);

  const toggleFeedback = useCallback(
    (turnId: string, feedback: "up" | "down") => {
      dispatch({ type: "TOGGLE_FEEDBACK", turnId, feedback });
    },
    [],
  );

  const runTurn = useCallback(
    async (turn: ImageStudioTurn, allTurnsBefore: readonly ImageStudioTurn[]) => {
      activeControllerRef.current?.controller.abort();
      const controller = new AbortController();
      activeControllerRef.current = { turnId: turn.id, controller };

      const effectivePrompt = composeEffectivePrompt({
        rawPrompt: turn.request.prompt,
        styleHandle: turn.request.presetHandle,
        styleInstruction:
          turn.refinedPrompt && turn.refinedPrompt !== turn.request.prompt
            ? turn.refinedPrompt
            : null,
      });

      try {
        if (turn.request.isEdit) {
          const response = await editImageAsync({
            turnId: turn.id,
            signal: controller.signal,
            payload: {
              prompt: turn.request.prompt,
              aspectRatio: turn.request.aspectRatio,
              sourceImage: turn.request.uploadedImage
                ? {
                    base64: turn.request.uploadedImage.base64,
                    mimeType: turn.request.uploadedImage.mimeType,
                  }
                : undefined,
              sourceImageUrl: !turn.request.uploadedImage
                ? (turn.request.sourceImageUrl ?? undefined)
                : undefined,
              previousInteractionId: turn.request.previousInteractionId,
              history: buildConversationEditHistory(allTurnsBefore, turn.id),
            },
          });

          if (controller.signal.aborted) return;

          const resolvedUrl =
            response.imageUrl ??
            (response.base64
              ? `data:${response.mimeType};base64,${response.base64}`
              : null);

          if (!resolvedUrl) {
            throw new Error("Edit endpoint did not return an image.");
          }

          dispatch({
            type: "APPLY_EDIT_SUCCESS",
            turnId: turn.id,
            imageUrl: resolvedUrl,
            modelLabel: response.model || "Nano Banana 3",
            interactionId: response.interactionId,
            refinedPrompt: response.refinedPrompt ?? null,
          });
          return;
        }

        const summary = await generateImageAsync({
          conversationId: "image-studio",
          assistantMessageId: turn.id,
          signal: controller.signal,
          payload: {
            prompt: effectivePrompt || turn.request.prompt,
            aspectRatio: turn.request.aspectRatio,
          },
          onEvent: (event) => {
            dispatch({
              type: "APPLY_STREAM_EVENT",
              turnId: turn.id,
              event,
            });
          },
        });

        if (summary.aborted || controller.signal.aborted) {
          dispatch({ type: "ABORT_TURN", turnId: turn.id });
        }
      } catch (error) {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          dispatch({ type: "ABORT_TURN", turnId: turn.id });
          return;
        }
        dispatch({
          type: "APPLY_ERROR",
          turnId: turn.id,
          message:
            error instanceof Error
              ? error.message
              : "Failed to process image request.",
        });
      } finally {
        if (activeControllerRef.current?.turnId === turn.id) {
          activeControllerRef.current = null;
        }
      }
    },
    [editImageAsync, generateImageAsync],
  );

  const submitPrompt = useCallback(
    async (options?: {
      overridePrompt?: string;
      overrideSourceTurnId?: string | null;
    }) => {
      if (isBusy) return;
      const current = stateRef.current;
      const rawPrompt = (options?.overridePrompt ?? current.draft).trim();
      if (!rawPrompt) {
        dispatch({
          type: "SET_VALIDATION_ERROR",
          error: "Describe the image or edit you want to create.",
        });
        return;
      }

      const turn = buildTurnFromSubmission({
        state: current,
        turnId: createEntityId("studio-turn"),
        now: Date.now(),
        overridePrompt: rawPrompt,
        overrideSourceTurnId: options?.overrideSourceTurnId,
      });

      const snapshotTurns = [...current.turns];
      dispatch({ type: "SUBMIT_TURN", turn });
      await runTurn(turn, snapshotTurns);
    },
    [isBusy, runTurn],
  );

  const retryTurn = useCallback(
    async (turnId: string) => {
      if (isBusy) return;
      const current = stateRef.current;
      const target = current.turns.find((turn) => turn.id === turnId);
      if (!target) return;

      const freshTurn: ImageStudioTurn = {
        ...target,
        id: createEntityId("studio-turn"),
        stage: "refining",
        imageUrl: null,
        key: null,
        error: null,
        createdAt: Date.now(),
      };

      const turnsBefore = current.turns.filter((turn) => turn.id !== turnId);
      dispatch({ type: "RETRY_TURN", turnId, newTurn: freshTurn });
      await runTurn(freshTurn, turnsBefore);
    },
    [isBusy, runTurn],
  );

  const stopGeneration = useCallback(() => {
    const active = activeControllerRef.current;
    if (!active) return;
    active.controller.abort();
    dispatch({ type: "ABORT_TURN", turnId: active.turnId });
    activeControllerRef.current = null;
  }, []);

  const resetStudio = useCallback(() => {
    activeControllerRef.current?.controller.abort();
    activeControllerRef.current = null;
    uploadTokenRef.current += 1;
    revokeAllTrackedUrls();
    dispatch({ type: "RESET_STUDIO" });
  }, [revokeAllTrackedUrls]);

  return {
    state,
    activeEditTarget,
    isBusy,
    setDraft,
    setAspectRatio,
    setCategory,
    selectPreset,
    clearStyle,
    attachFile,
    removeAttachment,
    selectEditTarget,
    clearEditTarget,
    toggleFeedback,
    submitPrompt,
    retryTurn,
    stopGeneration,
    resetStudio,
  };
}
