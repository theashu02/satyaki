import {
  getModel,
  sanitizeProviderError,
  type CompareEvent,
  type ModelUsage,
} from "@satyaki/ai";
import { createPdfAgent } from "@satyaki/ai-agents";
import { formatErrorMessage } from "../../../common/async/async-event-queue.js";
import type { LatexPdfCandidateContext } from "./types.js";

export async function runLatexPdfAgentStream(params: {
  modelId: string;
  prompt: string;
  latexPdfContext: LatexPdfCandidateContext;
  disableReasoning: boolean;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): Promise<void> {
  const { modelId, prompt, latexPdfContext, disableReasoning, signal, emit } =
    params;
  const startedAt = performance.now();
  let ttftMs: number | null = null;
  let hasMeaningfulOutput = false;
  let usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };

  try {
    const model =
      latexPdfContext.modelOverride ?? getModel(modelId, { disableReasoning });
    const agent = createPdfAgent({
      model,
      services: latexPdfContext.services,
      resolveUploadedPdf: latexPdfContext.resolveUploadedPdf,
    });

    const { stream, state } = await agent.stream(
      {
        documentId: latexPdfContext.activeArtifactId,
        conversationId: latexPdfContext.chatId,
        userId: latexPdfContext.ownerId,
        requestId: latexPdfContext.requestId,
        abortSignal: signal,
        onStatus: (status, details) => {
          if (signal.aborted) return;
          emit({
            event: "document_status",
            data: {
              documentId:
                details?.documentId ??
                state.documentId ??
                latexPdfContext.activeArtifactId ??
                "",
              artifactType: "pdf",
              status,
              ...(details?.version !== undefined
                ? { version: details.version }
                : {}),
              ...(details?.title !== undefined ? { title: details.title } : {}),
              ...(details?.templateId !== undefined
                ? { templateId: details.templateId }
                : {}),
              ...(details?.message !== undefined
                ? { message: details.message }
                : {}),
              ...(details?.error !== undefined ? { error: details.error } : {}),
            },
          });
        },
      },
      {
        prompt,
        selectedVersion: latexPdfContext.selectedVersion,
      },
    );

    for await (const part of stream.fullStream) {
      if (signal.aborted) {
        return;
      }

      if (part.type === "text-delta" && part.text.length > 0) {
        if (ttftMs === null) {
          ttftMs = Math.max(0, Math.round(performance.now() - startedAt));
        }
        if (part.text.trim()) hasMeaningfulOutput = true;
        emit({ event: "model_delta", data: { modelId, delta: part.text } });
      } else if (part.type === "error") {
        throw part.error instanceof Error
          ? part.error
          : new Error(formatErrorMessage(part.error));
      } else if (part.type === "finish") {
        usage = {
          inputTokens: part.totalUsage.inputTokens ?? 0,
          outputTokens: part.totalUsage.outputTokens ?? 0,
        };
      }
    }

    if (signal.aborted) {
      return;
    }

    if (state.savedRevision && state.document) {
      emit({
        event: "document_artifact",
        data: {
          documentId: state.document.id,
          version: state.savedRevision.version,
          title: state.document.title,
          templateId: state.document.templateId,
          type: state.document.type,
          pdfStoragePath: state.savedRevision.pdfStoragePath,
          warnings: state.savedRevision.compileWarnings,
        },
      });
      if (!hasMeaningfulOutput) {
        const fallback = `Compiled "${state.document.title}" (v${state.savedRevision.version}).`;
        hasMeaningfulOutput = true;
        emit({ event: "model_delta", data: { modelId, delta: fallback } });
      }
    }

    if (!hasMeaningfulOutput) {
      throw new Error(`Model "${modelId}" produced an empty response.`);
    }

    const totalMs = Math.max(0, Math.round(performance.now() - startedAt));
    emit({
      event: "model_done",
      data: {
        modelId,
        ttftMs: ttftMs ?? totalMs,
        totalMs,
        usage,
      },
    });
  } catch (error) {
    if (!signal.aborted) {
      emit({
        event: "model_error",
        data: {
          modelId,
          error: sanitizeProviderError(error, formatErrorMessage(error)),
        },
      });
    }
  }
}
