import { describe, expect, test } from "bun:test";
import {
  buildConversationEditHistory,
  buildTurnFromSubmission,
  findActiveEditTargetTurn,
  imageStudioReducer,
  INITIAL_IMAGE_STUDIO_STATE,
  type AttachedImageAsset,
  type ImageStudioState,
} from "./imageStudioState";

const SAMPLE_ATTACHMENT: AttachedImageAsset = {
  id: "att-1",
  name: "photo.png",
  mimeType: "image/png",
  size: 1024,
  base64: "iVBORw0KGgo=",
  previewUrl: "blob:http://localhost:3000/sample-photo",
};

describe("imageStudioState", () => {
  test("chains follow-up edit automatically against the latest completed generation", () => {
    let state: ImageStudioState = {
      ...INITIAL_IMAGE_STUDIO_STATE,
      draft: "a mountain sunrise",
    };
    const firstTurn = buildTurnFromSubmission({
      state,
      turnId: "turn-1",
      now: 1000,
    });
    expect(firstTurn.request.isEdit).toBe(false);

    state = imageStudioReducer(state, { type: "SUBMIT_TURN", turn: firstTurn });
    state = imageStudioReducer(state, {
      type: "APPLY_STREAM_EVENT",
      turnId: "turn-1",
      event: {
        stage: "complete",
        id: "img-1",
        imageUrl: "http://localhost:9000/generated-images/one.jpg",
        key: "generations/one.jpg",
        originalPrompt: "a mountain sunrise",
        refinedPrompt: "Golden mountain sunrise over peaks",
      },
    });

    const target = findActiveEditTargetTurn(state);
    expect(target?.id).toBe("turn-1");

    state = imageStudioReducer(state, {
      type: "SET_DRAFT",
      draft: "make the background blue",
    });
    const followUp = buildTurnFromSubmission({
      state,
      turnId: "turn-2",
      now: 2000,
    });
    expect(followUp.request.isEdit).toBe(true);
    expect(followUp.request.sourceTurnId).toBe("turn-1");
    expect(followUp.request.sourceImageUrl).toBe(
      "http://localhost:9000/generated-images/one.jpg",
    );

    const history = buildConversationEditHistory(state.turns);
    expect(history).toEqual([
      { role: "user", prompt: "a mountain sunrise" },
      {
        role: "model",
        imageUrl: "http://localhost:9000/generated-images/one.jpg",
      },
    ]);
  });

  test("preserves prompt and uploaded attachment if a request fails", () => {
    let state: ImageStudioState = {
      ...INITIAL_IMAGE_STUDIO_STATE,
      draft: "add studio lighting",
      attachedImage: SAMPLE_ATTACHMENT,
    };
    const turn = buildTurnFromSubmission({
      state,
      turnId: "turn-err",
      now: 1000,
    });
    expect(turn.request.isEdit).toBe(true);
    expect(turn.request.uploadedImage?.name).toBe("photo.png");

    state = imageStudioReducer(state, { type: "SUBMIT_TURN", turn });
    expect(state.draft).toBe("");
    expect(state.attachedImage).toBeNull();

    state = imageStudioReducer(state, {
      type: "APPLY_ERROR",
      turnId: "turn-err",
      message: "Backend edit endpoint unavailable",
    });
    expect(state.draft).toBe("add studio lighting");
    expect(state.attachedImage?.name).toBe("photo.png");
    expect(state.turns[0]?.stage).toBe("error");
    expect(state.turns[0]?.error).toBe("Backend edit endpoint unavailable");
  });

  test("clearing edit target unlocks fresh text-to-image generation until next result", () => {
    let state: ImageStudioState = {
      ...INITIAL_IMAGE_STUDIO_STATE,
      draft: "a red fox",
    };
    const turn = buildTurnFromSubmission({
      state,
      turnId: "turn-1",
      now: 1000,
    });
    state = imageStudioReducer(state, { type: "SUBMIT_TURN", turn });
    state = imageStudioReducer(state, {
      type: "APPLY_EDIT_SUCCESS",
      turnId: "turn-1",
      imageUrl: "data:image/png;base64,AAA",
      modelLabel: "Nano Banana 3",
      interactionId: "int-123",
    });

    state = imageStudioReducer(state, { type: "CLEAR_EDIT_TARGET" });
    expect(findActiveEditTargetTurn(state)).toBeNull();

    state = imageStudioReducer(state, { type: "SET_DRAFT", draft: "a blue owl" });
    const nextTurn = buildTurnFromSubmission({
      state,
      turnId: "turn-2",
      now: 2000,
    });
    expect(nextTurn.request.isEdit).toBe(false);
    expect(nextTurn.request.sourceImageUrl).toBeNull();
  });
});
