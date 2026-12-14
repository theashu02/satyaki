import type { GeminiCanvasArtifact } from "@/common/types";
import { createEntityId } from "@/common/utils/async";
import { isMarkdownLanguage, parseCanvasInput } from "@/common/utils/canvas";
import {
  setActiveTool,
  setDraft,
  setUnlinkedEditConversationId,
} from "../slices/composerSlice";
import { syncCanvasArtifactContent } from "../slices/conversations";
import {
  openCanvasArtifact,
  updateActiveCanvasDraft,
} from "../slices/workspaceUiSlice";
import { selectConversationThunk } from "./conversationThunks";
import type { AppThunk } from "./shared";

export const openArtifactFromLibraryThunk =
  (conversationId: string, artifact: GeminiCanvasArtifact): AppThunk =>
  (dispatch) => {
    dispatch(selectConversationThunk(conversationId));
    dispatch(openCanvasArtifact(artifact));
  };

export const openCodeInCanvasThunk =
  (code: string, language: string): AppThunk =>
  (dispatch) => {
    const normalizedLang = language.trim().toLowerCase();
    const isHtml = normalizedLang === "html";
    const isDocument = isMarkdownLanguage(normalizedLang);
    const parsedContent = parseCanvasInput(code, normalizedLang);

    const artifact: GeminiCanvasArtifact = {
      id: createEntityId("canvas"),
      title: isHtml
        ? "HTML Preview"
        : isDocument
          ? "Response Preview"
          : `${language.toUpperCase()} Snippet`,
      language,
      kind: isHtml ? "html" : isDocument ? "document" : "code",
      content: parsedContent,
      updatedAt: Date.now(),
    };
    dispatch(openCanvasArtifact(artifact));
  };

export const updateActiveCanvasContentThunk =
  (content: string): AppThunk =>
  (dispatch, getState) => {
    const state = getState();
    const activeCanvas = state.workspaceUi.activeCanvas;
    if (!activeCanvas) return;

    const updatedAt = Date.now();
    dispatch(updateActiveCanvasDraft({ content, updatedAt }));

    const activeConversationId = state.workspaceUi.activeConversationId;
    if (activeConversationId) {
      dispatch(
        syncCanvasArtifactContent({
          conversationId: activeConversationId,
          artifact: { ...activeCanvas, content, updatedAt },
        }),
      );
    }
  };

export const editImagePromptThunk =
  (prompt: string): AppThunk =>
  (dispatch) => {
    dispatch(setActiveTool("create-images"));
    dispatch(setUnlinkedEditConversationId(null));
    dispatch(setDraft(prompt));
  };
