import type { SseEvent } from "@satyaki/types";
import { AppError } from "../../common/errors/app-error.js";

const encoder = new TextEncoder();
const CONNECTED_COMMENT = encoder.encode(": connected\n\n");
const LINE_BREAK_RE = /[\r\n]/;
const EVENT_ID_INVALID_RE = /[\r\n\0]/;
const DEFAULT_MAX_SUBSCRIBERS = 1_000;
const SUBSCRIBER_HIGH_WATER_MARK = 64;

export interface SseHubTransport {
  publish: (event: SseEvent) => Promise<void> | void;
  subscribe: (onEvent: (event: SseEvent) => void) => () => void;
  close?: () => Promise<void>;
}

export interface SseHubOptions {
  maxSubscribers?: number;
  transport?: SseHubTransport;
  onTransportError?: (error: Error) => void;
}

export interface SseHub {
  subscribe: (signal?: AbortSignal) => ReadableStream<Uint8Array>;
  publish: (event: SseEvent) => void;
  closeAll: () => void;
  close: () => Promise<void>;
  readonly subscriberCount: number;
}

interface SubscriberEntry {
  controller: ReadableStreamDefaultController<Uint8Array>;
  cleanup: () => void;
}

function encodeEvent(event: SseEvent): Uint8Array {
  if (LINE_BREAK_RE.test(event.event)) {
    throw new TypeError("SSE event names must not contain line breaks");
  }
  if (event.id !== undefined && EVENT_ID_INVALID_RE.test(event.id)) {
    throw new TypeError(
      "SSE event IDs must not contain line breaks or null bytes",
    );
  }

  const serializedData = JSON.stringify(event.data);
  if (serializedData === undefined) {
    throw new TypeError("SSE event data must be JSON serializable");
  }

  // RFC 8259 JSON.stringify never emits raw CR/LF characters.
  const frame =
    event.id === undefined
      ? `event: ${event.event}\ndata: ${serializedData}\n\n`
      : `id: ${event.id}\nevent: ${event.event}\ndata: ${serializedData}\n\n`;
  return encoder.encode(frame);
}

export function createSseHub(options?: SseHubOptions): SseHub {
  const maxSubscribers = options?.maxSubscribers ?? DEFAULT_MAX_SUBSCRIBERS;
  const transport = options?.transport;
  const onTransportError = options?.onTransportError;
  const subscribers = new Set<SubscriberEntry>();
  let unsubscribeTransport: (() => void) | null = null;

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

  const dispatchLocal = (encodedEvent: Uint8Array) => {
    for (const entry of subscribers) {
      // Drop stalled slow consumers before they cause unbounded heap growth.
      if (
        entry.controller.desiredSize !== null &&
        entry.controller.desiredSize <= 0
      ) {
        removeEntry(entry, true);
        continue;
      }
      try {
        entry.controller.enqueue(encodedEvent);
      } catch {
        removeEntry(entry, false);
      }
    }
  };

  const ensureTransportSubscribed = () => {
    if (!transport || unsubscribeTransport) return;
    unsubscribeTransport = transport.subscribe((event) => {
      if (subscribers.size === 0) return;
      try {
        dispatchLocal(encodeEvent(event));
      } catch (error) {
        onTransportError?.(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    });
  };

  const closeAll = () => {
    for (const entry of [...subscribers]) {
      removeEntry(entry, true);
    }
    if (unsubscribeTransport) {
      unsubscribeTransport();
      unsubscribeTransport = null;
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

      ensureTransportSubscribed();

      let entry: SubscriberEntry | undefined;

      return new ReadableStream<Uint8Array>(
        {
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
            try {
              controller.enqueue(CONNECTED_COMMENT);
            } catch {
              removeEntry(entry, false);
            }
          },
          cancel() {
            if (entry) {
              removeEntry(entry, false);
            }
          },
        },
        new CountQueuingStrategy({ highWaterMark: SUBSCRIBER_HIGH_WATER_MARK }),
      );
    },
    publish(event: SseEvent): void {
      const encodedEvent = encodeEvent(event);

      if (!transport) {
        dispatchLocal(encodedEvent);
        return;
      }

      void Promise.resolve(transport.publish(event)).catch((error) => {
        onTransportError?.(
          error instanceof Error ? error : new Error(String(error)),
        );
        dispatchLocal(encodedEvent);
      });
    },
    closeAll,
    async close(): Promise<void> {
      closeAll();
      await transport?.close?.();
    },
    get subscriberCount(): number {
      return subscribers.size;
    },
  };
}
