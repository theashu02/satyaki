import type { EmitCompareEvent } from "../event-stream.js";
import { createPdfSession, documentArtifactEvent } from "./session.js";
import { ModelOutput } from "../model-output.js";
import type { LatexPdfCandidateContext } from "./types.js";

export async function runLatexPdfAgentStream(params: {
  modelId: string;
  prompt: string;
  latexPdfContext: LatexPdfCandidateContext;
  disableReasoning: boolean;
  signal: AbortSignal;
  emit: EmitCompareEvent;
}): Promise<void> {
  const { modelId, prompt, latexPdfContext, disableReasoning, signal, emit } =
    params;
  const output = new ModelOutput(modelId, emit);

  try {
    const { agent, execution } = createPdfSession({
      context: latexPdfContext,
      modelId,
      disableReasoning,
      signal,
      emit,
    });
    const { stream, state } = await agent.stream(execution, {
      prompt,
      selectedVersion: latexPdfContext.selectedVersion,
    });

    await output.consume(stream.fullStream, signal);

    if (signal.aborted) {
      return;
    }

    let fallback: string | undefined;
    if (state.savedRevision && state.document) {
      await emit(documentArtifactEvent(state.document, state.savedRevision));
      fallback = `Compiled "${state.document.title}" (v${state.savedRevision.version}).`;
    }
    await output.finish(fallback);
  } catch (error) {
    if (!signal.aborted) await output.fail(error);
  }
}
