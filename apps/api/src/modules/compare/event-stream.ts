import type { CompareEvent } from "@satyaki/ai";

export type EmitCompareEvent = (event: CompareEvent) => Promise<void>;

export type CandidateExecutor = (params: {
  prompt: string;
  signal: AbortSignal;
  emit: EmitCompareEvent;
}) => Promise<void>;

export async function* runSingleCandidate(params: {
  prompt: string;
  signal: AbortSignal;
  executor: CandidateExecutor;
}): AsyncGenerator<CompareEvent> {
  const { prompt, signal, executor } = params;
  if (signal.aborted) return;
  const lifetime = new AbortController();
  const producerSignal = AbortSignal.any([signal, lifetime.signal]);
  const events = new TransformStream<CompareEvent, CompareEvent>();
  const writer = events.writable.getWriter();
  const reader = events.readable.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });

  async function produce() {
    try {
      await executor({
        prompt,
        signal: producerSignal,
        // Token producers await the write. Synchronous SDK status callbacks can also use it.
        emit: (event) => writer.write(event).catch(() => {}),
      });
      if (!producerSignal.aborted) await writer.close();
    } catch (error) {
      await writer.abort(error).catch(() => {});
    } finally {
      writer.releaseLock();
    }
  }
  void produce();
  try {
    while (!signal.aborted) {
      const next = await reader.read();
      if (next.done || signal.aborted) break;
      yield next.value;
    }
    if (!signal.aborted) yield { event: "done", data: {} };
  } finally {
    lifetime.abort();
    signal.removeEventListener("abort", cancel);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
