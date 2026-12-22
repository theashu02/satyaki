import type { SseEvent } from "@satyaki/types";
import { AppError } from "../../common/errors/app-error.js";

const encoder = new TextEncoder();
const DEFAULT_MAX_SUBSCRIBERS = 1_000;

export interface SseHubOptions {
  maxSubscribers?: number;
}

export interface SseHub {
  subscribe: (signal?: AbortSignal) => ReadableStream<Uint8Array>;
  publish: (event: SseEvent) => void;
  closeAll: () => void;
  readonly subscriberCount: number;
}

interface SubscriberEntry {
  controller: ReadableStreamDefaultController<Uint8Array>;
  cleanup: () => void;
}

function encodeEvent(event: SseEvent): Uint8Array {
  if (/[\r\n]/.test(event.event)) {
    throw new TypeError("SSE event names must not contain line breaks");
  }
  if (event.id !== undefined && /[\r\n\0]/.test(event.id)) {
    throw new TypeError(
      "SSE event IDs must not contain line breaks or null bytes",
    );
  }

  const serializedData = JSON.stringify(event.data);

  if (serializedData === undefined) {
    throw new TypeError("SSE event data must be JSON serializable");
  }

  const fields = [
    ...(event.id === undefined ? [] : [`id: ${event.id}`]),
    `event: ${event.event}`,
    ...serializedData.split(/\r?\n/).map((line) => `data: ${line}`),
    "",
    "",
  ];

  return encoder.encode(fields.join("\n"));
}

export function createSseHub(options?: SseHubOptions): SseHub {
  const maxSubscribers = options?.maxSubscribers ?? DEFAULT_MAX_SUBSCRIBERS;
  const subscribers = new Set<SubscriberEntry>();

  const removeEntry = (entry: SubscriberEntry, closeStream: boolean) => {
    if (!subscribers.delete(entry)) return;
    entry.cleanup();
    if (closeStream) {
      try {
        entry.controller.close();
      } catch {
        // Ignore controllers already closed by client disconnect
      }
    }
  };

  return {
    subscribe(signal?: AbortSignal): ReadableStream<Uint8Array> {
      if (subscribers.size >= maxSubscribers) {
        throw new AppError(
          503,
          "SSE_CAPACITY_EXCEEDED",
          "Maximum concurrent SSE subscriber capacity reached.",
        );
      }

      let entry: SubscriberEntry | undefined;

      return new ReadableStream<Uint8Array>({
        start(controller) {
          if (signal?.aborted) {
            try {
              controller.close();
            } catch {
              // Ignore already closed controller
            }
            return;
          }

          const onAbort = () => {
            if (entry) removeEntry(entry, true);
          };
          const cleanup = () => {
            signal?.removeEventListener("abort", onAbort);
          };

          entry = { controller, cleanup };
          subscribers.add(entry);
          signal?.addEventListener("abort", onAbort, { once: true });
          controller.enqueue(encoder.encode(": connected\n\n"));
        },
        cancel() {
          if (entry) {
            removeEntry(entry, false);
          }
        },
      });
    },
    publish(event: SseEvent): void {
      const encodedEvent = encodeEvent(event);

      for (const entry of subscribers) {
        try {
          entry.controller.enqueue(encodedEvent);
        } catch {
          removeEntry(entry, false);
        }
      }
    },
    closeAll(): void {
      for (const entry of [...subscribers]) {
        removeEntry(entry, true);
      }
    },
    get subscriberCount(): number {
      return subscribers.size;
    },
  };
}
