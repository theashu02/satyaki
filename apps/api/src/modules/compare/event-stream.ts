import type { CompareEvent } from "@satyaki/ai";
import {
  createAsyncEventQueue,
  drainEventQueue,
} from "../../common/async/async-event-queue.js";

export type CandidateExecutor = (params: {
  prompt: string;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}) => Promise<void>;

export async function* runSingleCandidate(params: {
  prompt: string;
  signal: AbortSignal;
  executor: CandidateExecutor;
}): AsyncGenerator<CompareEvent> {
  const { prompt, signal, executor } = params;
  const queue = createAsyncEventQueue<CompareEvent>();
  let done = false;

  const task = (async () => {
    try {
      await executor({
        prompt,
        signal,
        emit: (event) => queue.push(event),
      });
    } finally {
      done = true;
      queue.wake();
    }
  })();

  try {
    yield* drainEventQueue({
      queue,
      isDone: () => done,
      signal,
    });
    if (!signal.aborted) {
      yield { event: "done", data: {} };
    }
  } finally {
    await task;
  }
}

