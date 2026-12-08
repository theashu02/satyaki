import type { SseEvent } from "@satyaki/types";

const encoder = new TextEncoder();

export interface SseHub {
  subscribe: () => ReadableStream<Uint8Array>;
  publish: (event: SseEvent) => void;
  closeAll: () => void;
  readonly subscriberCount: number;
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

export function createSseHub(): SseHub {
  const subscribers = new Set<ReadableStreamDefaultController<Uint8Array>>();

  return {
    subscribe(): ReadableStream<Uint8Array> {
      let subscriber: ReadableStreamDefaultController<Uint8Array> | undefined;

      return new ReadableStream<Uint8Array>({
        start(controller) {
          subscriber = controller;
          subscribers.add(controller);
          controller.enqueue(encoder.encode(": connected\n\n"));
        },
        cancel() {
          if (subscriber) {
            subscribers.delete(subscriber);
          }
        },
      });
    },
    publish(event: SseEvent): void {
      const encodedEvent = encodeEvent(event);

      for (const subscriber of [...subscribers]) {
        try {
          subscriber.enqueue(encodedEvent);
        } catch {
          subscribers.delete(subscriber);
        }
      }
    },
    closeAll(): void {
      for (const subscriber of [...subscribers]) {
        try {
          subscriber.close();
        } catch {
          // Ignore controllers already closed by client disconnect
        } finally {
          subscribers.delete(subscriber);
        }
      }
    },
    get subscriberCount(): number {
      return subscribers.size;
    },
  };
}
