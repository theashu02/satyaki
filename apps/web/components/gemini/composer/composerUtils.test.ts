import { describe, expect, test } from "bun:test";
import {
  addAttachments,
  makeStore,
  selectComposerNonImageAttachments,
  selectComposerPlaceholderFields,
  selectHasComposerAttachments,
  selectHasNonImageComposerAttachments,
  selectHasUploadingComposerAttachment,
  setChatModelId,
  setComposerMode,
  updateAttachment,
} from "@/store";
import {
  COMPOSER_FILE_ACCEPT,
  getComposerToolMeta,
  resolveComposerPlaceholder,
  resolveComposerToolId,
  stripMentionsForTool,
} from "./composerUtils";

describe("composerUtils", () => {
  test("resolveComposerToolId prioritizes image mode and hides web-search when disabled", () => {
    expect(
      resolveComposerToolId({
        activeTool: "web-search",
        isImageMode: true,
        isWebSearchEnabled: true,
      }),
    ).toBe("create-images");
    expect(
      resolveComposerToolId({
        activeTool: "web-search",
        isImageMode: false,
        isWebSearchEnabled: false,
      }),
    ).toBeNull();
    expect(
      resolveComposerToolId({
        activeTool: "research-paper",
        isImageMode: false,
        isWebSearchEnabled: false,
      }),
    ).toBe("research-paper");
  });

  test("getComposerToolMeta returns matching tool metadata or null", () => {
    expect(getComposerToolMeta(null)).toBeNull();
    expect(getComposerToolMeta("create-images")?.id).toBe("create-images");
  });

  test("stripMentionsForTool strips mentions only for mention-backed tools", () => {
    expect(stripMentionsForTool("research-paper", "@Research Papers transformers")).toBe(
      "transformers",
    );
    expect(stripMentionsForTool("developer-search", "@Developer next dynamic")).toBe(
      "next dynamic",
    );
    expect(stripMentionsForTool("web-search", "@Developer keep me")).toBe(
      "@Developer keep me",
    );
  });

  test("resolveComposerPlaceholder resolves priority order cleanly", () => {
    const base = {
      isImageMode: false,
      hasAttachments: false,
      hasEditTargetImage: false,
      isWebSearchEnabled: false,
      webSearchMode: "fast" as const,
      activeToolPlaceholder: undefined,
      activeGemName: null,
      composerMode: "chat" as const,
      chatModelId: "openrouter/free",
    };

    expect(
      resolveComposerPlaceholder({ ...base, isImageMode: true, hasAttachments: true }),
    ).toBe("Describe how to edit or refine this image...");
    expect(resolveComposerPlaceholder({ ...base, isImageMode: true })).toBe(
      "Describe your image",
    );
    expect(resolveComposerPlaceholder({ ...base, isWebSearchEnabled: true })).toContain(
      "Search live web",
    );
    expect(
      resolveComposerPlaceholder({ ...base, activeToolPlaceholder: "Search papers..." }),
    ).toBe("Search papers...");
    expect(resolveComposerPlaceholder({ ...base, activeGemName: "Coach" })).toBe(
      "Ask Coach...",
    );
    expect(resolveComposerPlaceholder({ ...base, composerMode: "task" })).toBe(
      "Describe a task or workflow...",
    );
    expect(COMPOSER_FILE_ACCEPT.image).toBe("image/*");
  });
});

describe("composerSelectors", () => {
  test("tracks attachment booleans and memoizes non-image attachment filtering", () => {
    const store = makeStore();
    expect(selectHasComposerAttachments(store.getState())).toBe(false);
    expect(selectHasUploadingComposerAttachment(store.getState())).toBe(false);
    expect(selectHasNonImageComposerAttachments(store.getState())).toBe(false);

    store.dispatch(
      addAttachments([
        {
          id: "img_1",
          name: "photo.png",
          size: 100,
          mimeType: "image/png",
          previewUrl: "blob:photo",
        },
        {
          id: "pdf_1",
          name: "spec.pdf",
          size: 200,
          mimeType: "application/pdf",
          documentAttachmentKind: "pdf",
          documentUploadStage: "uploading",
        },
      ]),
    );

    const stateUploading = store.getState();
    expect(selectHasComposerAttachments(stateUploading)).toBe(true);
    expect(selectHasUploadingComposerAttachment(stateUploading)).toBe(true);
    expect(selectHasNonImageComposerAttachments(stateUploading)).toBe(true);
    const nonImages = selectComposerNonImageAttachments(stateUploading);
    expect(nonImages.map((a) => a.id)).toEqual(["pdf_1"]);

    store.dispatch(
      updateAttachment({
        id: "pdf_1",
        patch: { documentUploadStage: "ready" },
      }),
    );
    expect(selectHasUploadingComposerAttachment(store.getState())).toBe(false);
    expect(selectComposerNonImageAttachments(stateUploading)).toBe(nonImages);

    const beforeFields = selectComposerPlaceholderFields(store.getState());
    store.dispatch(setComposerMode("task"));
    store.dispatch(setChatModelId("openrouter/free"));
    const afterFields = selectComposerPlaceholderFields(store.getState());
    expect(afterFields.composerMode).toBe("task");
    expect(afterFields).not.toBe(beforeFields);
  });
});
