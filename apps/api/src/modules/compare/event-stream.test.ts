import { expect, it } from "bun:test";
import { runSingleCandidate } from "./event-stream.js";

it("paces candidate output and aborts the producer when the reader leaves", async () => {
  let completedWrites = 0;
  let producerSignal: AbortSignal | undefined;
  const stream = runSingleCandidate({
    prompt: "test",
    signal: new AbortController().signal,
    async executor({ signal, emit }) {
      producerSignal = signal;
      for (let i = 0; i < 10 && !signal.aborted; i++) {
        await emit({
          event: "model_delta",
          data: { modelId: "test", delta: String(i) },
        });
        completedWrites++;
      }
    },
  });
  expect((await stream.next()).value?.event).toBe("model_delta");
  await Bun.sleep(0);
  expect(completedWrites).toBe(1);
  await stream.return(undefined);
  expect(producerSignal?.aborted).toBe(true);
});

it("releases a waiting reader on disconnect even when the producer has no output", async () => {
  const controller = new AbortController();
  let finish!: () => void;
  const stream = runSingleCandidate({
    prompt: "test",
    signal: controller.signal,
    executor: () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  });
  const pending = stream.next();
  controller.abort();
  try {
    expect((await pending).done).toBe(true);
  } finally {
    finish();
  }
});

it("propagates producer failures before sending completion", async () => {
  const stream = runSingleCandidate({
    prompt: "test",
    signal: new AbortController().signal,
    async executor() {
      throw new Error("producer failed");
    },
  });
  await expect(stream.next()).rejects.toThrow("producer failed");
});
