import {
  DEFAULT_ARENA_MODELS,
  DEFAULT_JUDGE_MODEL,
  getModel,
  runBlindJudge,
  streamText,
  type CompareEvent,
  type ModelUsage,
} from "@satyaki/ai";
import {
  createAsyncEventQueue,
  drainEventQueue,
  fisherYatesShuffle,
  formatErrorMessage,
  waitAbortable,
} from "../../shared/asyncQueue.js";
import type { CompareInput } from "./compare.schema.js";

const BLIND_LABELS = ["A", "B", "C"] as const;
const MAX_OUTPUT_TOKENS = 1024;

interface SucceededCandidate {
  modelId: string;
  text: string;
}

type CandidateExecutor = (params: {
  modelId: string;
  index: number;
  prompt: string;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}) => Promise<SucceededCandidate | null>;

async function streamMockCandidateOutput(params: {
  modelId: string;
  index: number;
  prompt: string;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): Promise<SucceededCandidate | null> {
  const { modelId, index, prompt, signal, emit } = params;
  const startedAt = performance.now();
  const preview = prompt.trim().slice(0, 60);
  const chunks = [
    `[${modelId}] `,
    `Key analysis for "${preview}": `,
    "modular decomposition keeps boundaries explicit, ",
    "concurrent execution lowers tail latency, ",
    "and structured evaluation verifies quality.",
  ];

  if (!(await waitAbortable(40 + index * 35, signal))) {
    return null;
  }

  let ttftMs: number | null = null;
  let fullText = "";

  for (const delta of chunks) {
    if (signal.aborted) {
      return null;
    }
    if (ttftMs === null) {
      ttftMs = Math.max(1, Math.round(performance.now() - startedAt));
    }
    fullText += delta;
    emit({ event: "model_delta", data: { modelId, delta } });
    if (!(await waitAbortable(30 + index * 10, signal))) {
      return null;
    }
  }

  const totalMs = Math.max(1, Math.round(performance.now() - startedAt));
  emit({
    event: "model_done",
    data: {
      modelId,
      ttftMs: ttftMs ?? totalMs,
      totalMs,
      usage: {
        inputTokens: Math.max(8, prompt.split(/\s+/).length * 2),
        outputTokens: chunks.length * 6,
      },
    },
  });

  return { modelId, text: fullText };
}

async function streamLiveCandidate(params: {
  modelId: string;
  prompt: string;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): Promise<SucceededCandidate | null> {
  const { modelId, prompt, signal, emit } = params;
  const startedAt = performance.now();
  let ttftMs: number | null = null;
  let accumulated = "";
  let usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };

  try {
    const result = streamText({
      model: getModel(modelId),
      prompt,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal: signal,
    });

    for await (const part of result.fullStream) {
      if (signal.aborted) {
        return null;
      }

      if (part.type === "text-delta" && part.text.length > 0) {
        if (ttftMs === null) {
          ttftMs = Math.max(0, Math.round(performance.now() - startedAt));
        }
        accumulated += part.text;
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
      return null;
    }

    if (!accumulated.trim()) {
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

    return { modelId, text: accumulated };
  } catch (error) {
    if (!signal.aborted) {
      emit({
        event: "model_error",
        data: { modelId, error: formatErrorMessage(error) },
      });
    }
    return null;
  }
}

async function* runCandidateFanOut(params: {
  models: readonly string[];
  prompt: string;
  signal: AbortSignal;
  executor: CandidateExecutor;
  succeededOut: SucceededCandidate[];
}): AsyncGenerator<CompareEvent> {
  const { models, prompt, signal, executor, succeededOut } = params;
  const queue = createAsyncEventQueue<CompareEvent>();
  let active = models.length;

  const tasks = models.map(async (modelId, index) => {
    try {
      const candidate = await executor({
        modelId,
        index,
        prompt,
        signal,
        emit: (event) => queue.push(event),
      });
      if (candidate) {
        succeededOut.push(candidate);
      }
    } finally {
      active -= 1;
      queue.wake();
    }
  });

  try {
    yield* drainEventQueue({
      queue,
      isDone: () => active === 0,
      signal,
    });
  } finally {
    await Promise.allSettled(tasks);
  }
}

async function* evaluateCandidates(params: {
  prompt: string;
  models: readonly string[];
  judgeModel: string;
  succeeded: readonly SucceededCandidate[];
  signal: AbortSignal;
  isMock: boolean;
}): AsyncGenerator<CompareEvent> {
  const { prompt, models, judgeModel, succeeded, signal, isMock } = params;

  if (signal.aborted) {
    return;
  }

  if (models.length <= 1) {
    yield { event: "done", data: {} };
    return;
  }

  if (succeeded.length === 0) {
    yield {
      event: "judge_error",
      data: { error: "All candidate models failed to generate a response." },
    };
    yield { event: "done", data: {} };
    return;
  }

  const shuffled = fisherYatesShuffle(succeeded);
  yield { event: "judge_start", data: { judgeModel } };

  if (isMock) {
    if (!(await waitAbortable(80, signal))) {
      return;
    }
    const rankings = shuffled.map((entry, idx) => ({
      modelId: entry.modelId,
      rank: idx + 1,
      accuracyScore: Math.max(6, 10 - idx),
      clarityScore: Math.max(6, 9 - idx),
      rationale: `Mock evaluation rank #${idx + 1} based on directness and clarity.`,
    }));

    yield {
      event: "judge_result",
      data: {
        judgeModel,
        winnerModel: rankings[0]?.modelId ?? models[0] ?? "unknown",
        summary:
          "Simulated blind evaluation ranked candidates cleanly by structure and conciseness.",
        rankings,
      },
    };
    yield { event: "done", data: {} };
    return;
  }

  try {
    const verdict = await runBlindJudge({
      prompt,
      judgeModelId: judgeModel,
      entries: shuffled.map((entry, idx) => ({
        label: BLIND_LABELS[idx] ?? `Option_${idx + 1}`,
        modelId: entry.modelId,
        text: entry.text,
      })),
      abortSignal: signal,
    });
    if (!signal.aborted) {
      yield { event: "judge_result", data: verdict };
    }
  } catch (error) {
    if (!signal.aborted) {
      yield {
        event: "judge_error",
        data: { error: formatErrorMessage(error) },
      };
    }
  }

  if (!signal.aborted) {
    yield { event: "done", data: {} };
  }
}

export async function* streamCompare(params: {
  input: CompareInput;
  signal: AbortSignal;
  isMock: boolean;
}): AsyncGenerator<CompareEvent> {
  const { input, signal, isMock } = params;
  const models: readonly string[] = input.models?.length
    ? input.models
    : DEFAULT_ARENA_MODELS;
  const judgeModel = input.judgeModel?.trim() || DEFAULT_JUDGE_MODEL;

  const streamController = new AbortController();
  const onParentAbort = () => streamController.abort();

  if (signal.aborted) {
    streamController.abort();
    return;
  }

  signal.addEventListener("abort", onParentAbort, { once: true });

  const succeeded: SucceededCandidate[] = [];
  const executor: CandidateExecutor = isMock
    ? streamMockCandidateOutput
    : ({ modelId, prompt, signal: execSignal, emit }) =>
        streamLiveCandidate({ modelId, prompt, signal: execSignal, emit });

  try {
    yield* runCandidateFanOut({
      models,
      prompt: input.prompt,
      signal: streamController.signal,
      executor,
      succeededOut: succeeded,
    });

    yield* evaluateCandidates({
      prompt: input.prompt,
      models,
      judgeModel,
      succeeded,
      signal: streamController.signal,
      isMock,
    });
  } finally {
    streamController.abort();
    signal.removeEventListener("abort", onParentAbort);
  }
}
