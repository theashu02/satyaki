import { Elysia, sse, t } from "elysia";
import {
  DEFAULT_ARENA_MODELS,
  DEFAULT_JUDGE_MODEL,
  getModel,
  runBlindJudge,
  streamText,
  type CompareEvent,
  type ModelUsage,
} from "@satyaki/ai";

const BLIND_LABELS = ["A", "B", "C"] as const;

interface SucceededCandidate {
  modelId: string;
  text: string;
}

function formatErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  return "Unexpected model streaming failure";
}

function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = result[i]!;
    result[i] = result[j]!;
    result[j] = current;
  }
  return result;
}

function createAsyncEventQueue<T>() {
  const buffer: T[] = [];
  let notify: (() => void) | null = null;

  const wake = () => {
    const resolver = notify;
    notify = null;
    resolver?.();
  };

  return {
    push(event: T) {
      buffer.push(event);
      wake();
    },
    shift(): T | undefined {
      return buffer.shift();
    },
    get length(): number {
      return buffer.length;
    },
    wake,
    waitForNext(): Promise<void> {
      return new Promise<void>((resolve) => {
        notify = resolve;
      });
    },
  };
}

function waitAbortable(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      clearTimeout(timerId);
      resolve(false);
    };
    const timerId = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function* drainEventQueue(params: {
  queue: ReturnType<typeof createAsyncEventQueue<CompareEvent>>;
  isDone: () => boolean;
  signal: AbortSignal;
}) {
  const { queue, isDone, signal } = params;
  while (!signal.aborted) {
    if (queue.length > 0) {
      const nextEvent = queue.shift();
      if (nextEvent) {
        yield sse({ event: nextEvent.event, data: nextEvent.data });
      }
      continue;
    }
    if (isDone()) break;
    await queue.waitForNext();
  }
}

async function* mockCompareStream(params: {
  prompt: string;
  models: readonly string[];
  judgeModel: string;
  controller: AbortController;
}) {
  const { prompt, models, judgeModel, controller } = params;
  const { signal } = controller;
  const queue = createAsyncEventQueue<CompareEvent>();
  const preview = prompt.trim().slice(0, 60);
  const completed: SucceededCandidate[] = [];
  let active = models.length;

  const tasks = models.map(async (modelId, index) => {
    const startedAt = performance.now();
    const chunks = [
      `[${modelId}] `,
      `Key analysis for "${preview}": `,
      `modular decomposition keeps boundaries explicit, `,
      `concurrent execution lowers tail latency, `,
      `and structured evaluation verifies quality.`,
    ];

    try {
      if (!(await waitAbortable(40 + index * 35, signal))) return;

      let ttftMs: number | null = null;
      let fullText = "";

      for (const delta of chunks) {
        if (signal.aborted) return;
        if (ttftMs === null) {
          ttftMs = Math.max(1, Math.round(performance.now() - startedAt));
        }
        fullText += delta;
        queue.push({ event: "model_delta", data: { modelId, delta } });
        if (!(await waitAbortable(30 + index * 10, signal))) return;
      }

      const totalMs = Math.max(1, Math.round(performance.now() - startedAt));
      completed.push({ modelId, text: fullText });
      queue.push({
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
    } finally {
      active -= 1;
      queue.wake();
    }
  });

  try {
    yield* drainEventQueue({ queue, isDone: () => active === 0, signal });
    if (signal.aborted) return;

    if (models.length <= 1) {
      yield sse({ event: "done", data: {} });
      return;
    }

    const shuffled = fisherYatesShuffle(completed);
    yield sse({ event: "judge_start", data: { judgeModel } });

    if (!(await waitAbortable(80, signal))) return;

    const rankings = shuffled.map((entry, idx) => ({
      modelId: entry.modelId,
      rank: idx + 1,
      accuracyScore: Math.max(6, 10 - idx),
      clarityScore: Math.max(6, 9 - idx),
      rationale: `Mock evaluation rank #${idx + 1} based on directness and clarity.`,
    }));

    yield sse({
      event: "judge_result",
      data: {
        judgeModel,
        winnerModel: rankings[0]?.modelId ?? models[0] ?? "unknown",
        summary:
          "Simulated blind evaluation ranked candidates cleanly by structure and conciseness.",
        rankings,
      },
    });
    yield sse({ event: "done", data: {} });
  } finally {
    controller.abort();
    await Promise.allSettled(tasks);
  }
}

export const compareRoute = new Elysia({ prefix: "/compare" }).post(
  "/",
  ({ body, request }) =>
    (async function* () {
      const models: readonly string[] = body.models?.length
        ? body.models
        : DEFAULT_ARENA_MODELS;
      const judgeModel = body.judgeModel?.trim() || DEFAULT_JUDGE_MODEL;

      const streamController = new AbortController();
      const queue = createAsyncEventQueue<CompareEvent>();

      const onClientAbort = () => {
        streamController.abort();
        queue.wake();
      };

      if (request.signal.aborted) {
        streamController.abort();
        return;
      }

      request.signal.addEventListener("abort", onClientAbort, { once: true });

      try {
        if (process.env.MOCK_STREAM === "true") {
          yield* mockCompareStream({
            prompt: body.prompt,
            models,
            judgeModel,
            controller: streamController,
          });
          return;
        }

        const succeeded: SucceededCandidate[] = [];
        let active = models.length;

        const streamTasks = models.map(async (modelId) => {
          const startedAt = performance.now();
          let ttftMs: number | null = null;
          let accumulated = "";
          let usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };

          try {
            const result = streamText({
              model: getModel(modelId),
              prompt: body.prompt,
              maxOutputTokens: 1024,
              abortSignal: streamController.signal,
            });

            for await (const part of result.fullStream) {
              if (streamController.signal.aborted) return;

              if (part.type === "text-delta" && part.text.length > 0) {
                if (ttftMs === null) {
                  ttftMs = Math.max(
                    0,
                    Math.round(performance.now() - startedAt),
                  );
                }
                accumulated += part.text;
                queue.push({
                  event: "model_delta",
                  data: { modelId, delta: part.text },
                });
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

            if (streamController.signal.aborted) return;

            if (!accumulated.trim()) {
              throw new Error(`Model "${modelId}" produced an empty response.`);
            }

            const totalMs = Math.max(0, Math.round(performance.now() - startedAt));
            succeeded.push({ modelId, text: accumulated });
            queue.push({
              event: "model_done",
              data: {
                modelId,
                ttftMs: ttftMs ?? totalMs,
                totalMs,
                usage,
              },
            });
          } catch (error) {
            if (!streamController.signal.aborted) {
              queue.push({
                event: "model_error",
                data: { modelId, error: formatErrorMessage(error) },
              });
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
            signal: streamController.signal,
          });

          if (streamController.signal.aborted) return;

          if (succeeded.length === 0) {
            if (models.length > 1) {
              yield sse({
                event: "judge_error",
                data: {
                  error: "All candidate models failed to generate a response.",
                },
              });
            }
            yield sse({ event: "done", data: {} });
            return;
          }

          if (models.length <= 1) {
            yield sse({ event: "done", data: {} });
            return;
          }

          const shuffled = fisherYatesShuffle(succeeded);
          const entries = shuffled.map((entry, idx) => ({
            label: BLIND_LABELS[idx] ?? `Option_${idx + 1}`,
            modelId: entry.modelId,
            text: entry.text,
          }));

          yield sse({ event: "judge_start", data: { judgeModel } });

          try {
            const verdict = await runBlindJudge({
              prompt: body.prompt,
              judgeModelId: judgeModel,
              entries,
              abortSignal: streamController.signal,
            });
            if (!streamController.signal.aborted) {
              yield sse({ event: "judge_result", data: verdict });
            }
          } catch (error) {
            if (!streamController.signal.aborted) {
              yield sse({
                event: "judge_error",
                data: { error: formatErrorMessage(error) },
              });
            }
          }

          if (!streamController.signal.aborted) {
            yield sse({ event: "done", data: {} });
          }
        } finally {
          streamController.abort();
          await Promise.allSettled(streamTasks);
        }
      } finally {
        streamController.abort();
        request.signal.removeEventListener("abort", onClientAbort);
      }
    })(),
  {
    body: t.Object({
      prompt: t.String({ minLength: 1 }),
      models: t.Optional(
        t.Array(t.String({ minLength: 1 }), { minItems: 1, maxItems: 3 }),
      ),
      judgeModel: t.Optional(t.String({ minLength: 1 })),
    }),
  },
);
