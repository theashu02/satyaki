export interface AsyncEventQueue<T> {
  push: (event: T) => void;
  shift: () => T | undefined;
  readonly length: number;
  wake: () => void;
  waitForNext: () => Promise<void>;
}

export function createAsyncEventQueue<T>(): AsyncEventQueue<T> {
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
      if (buffer.length > 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        notify = resolve;
      });
    },
  };
}

export function waitAbortable(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) {
    return Promise.resolve(false);
  }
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

export async function* drainEventQueue<T>(params: {
  queue: AsyncEventQueue<T>;
  isDone: () => boolean;
  signal: AbortSignal;
}): AsyncGenerator<T> {
  const { queue, isDone, signal } = params;
  while (!signal.aborted) {
    if (queue.length > 0) {
      const nextEvent = queue.shift();
      if (nextEvent !== undefined) {
        yield nextEvent;
      }
      continue;
    }
    if (isDone()) {
      break;
    }
    await queue.waitForNext();
  }
}

export function formatErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  return "Unexpected execution failure";
}

export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = result[i]!;
    result[i] = result[j]!;
    result[j] = current;
  }
  return result;
}
