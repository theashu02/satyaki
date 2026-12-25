import type { Valkey } from "iovalkey";
import { createValkeyClient } from "./client.js";

export interface ValkeyPubClient {
  publish(channel: string, message: string): Promise<number>;
  on?(event: "error", listener: (error: Error) => void): unknown;
  off?(event: "error", listener: (error: Error) => void): unknown;
  removeListener?(event: "error", listener: (error: Error) => void): unknown;
  quit(): Promise<unknown>;
  disconnect?(): void;
}

export interface ValkeySubClient {
  subscribe(channel: string): Promise<unknown>;
  unsubscribe(channel: string): Promise<unknown>;
  on(event: "message", listener: (channel: string, message: string) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  off?(event: "message", listener: (channel: string, message: string) => void): unknown;
  off?(event: "error", listener: (error: Error) => void): unknown;
  removeListener?(
    event: "message",
    listener: (channel: string, message: string) => void,
  ): unknown;
  removeListener?(event: "error", listener: (error: Error) => void): unknown;
  quit(): Promise<unknown>;
  disconnect?(): void;
}

async function quitWithTimeout(
  client: { quit(): Promise<unknown>; disconnect?(): void },
  timeoutMs = 2_000,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      client.quit(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Valkey quit timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
        timer.unref?.();
      }),
    ]);
  } catch {
    client.disconnect?.();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface ValkeyPubSubChannel<T> {
  publish(payload: T): Promise<void>;
  subscribe(listener: (payload: T) => void): () => void;
  close(): Promise<void>;
}

export interface CreateValkeyPubSubOptions {
  channel: string;
  url?: string;
  publisher?: ValkeyPubClient;
  subscriber?: ValkeySubClient;
  onError?: (error: Error) => void;
}

export function createValkeyPubSub<T>(
  options: CreateValkeyPubSubOptions,
): ValkeyPubSubChannel<T> {
  const { channel, onError } = options;
  const ownsPublisher = !options.publisher;
  const ownsSubscriber = !options.subscriber;
  const publisher: ValkeyPubClient =
    options.publisher ?? (createValkeyClient(options.url) as unknown as Valkey);
  const subscriber: ValkeySubClient =
    options.subscriber ?? (createValkeyClient(options.url) as unknown as Valkey);

  const listeners = new Set<(payload: T) => void>();
  let subscribed = false;
  let closed = false;

  const handleMessage = (incomingChannel: string, raw: string) => {
    if (incomingChannel !== channel || closed) return;
    let parsed: T;
    try {
      parsed = JSON.parse(raw) as T;
    } catch (error) {
      onError?.(
        error instanceof Error
          ? error
          : new Error("Failed to parse pub/sub payload"),
      );
      return;
    }

    for (const listener of listeners) {
      try {
        listener(parsed);
      } catch (error) {
        onError?.(error instanceof Error ? error : new Error(String(error)));
      }
    }
  };

  const handleError = (error: Error) => {
    if (!closed) {
      onError?.(error);
    }
  };

  subscriber.on("message", handleMessage);
  subscriber.on("error", handleError);
  if (ownsPublisher) {
    publisher.on?.("error", handleError);
  }

  const ensureSubscribed = () => {
    if (subscribed || closed) return;
    subscribed = true;
    void subscriber.subscribe(channel).catch((error) => {
      subscribed = false;
      onError?.(error instanceof Error ? error : new Error(String(error)));
    });
  };

  return {
    async publish(payload: T): Promise<void> {
      if (closed) return;
      await publisher.publish(channel, JSON.stringify(payload));
    },
    subscribe(listener: (payload: T) => void): () => void {
      if (closed) return () => {};
      listeners.add(listener);
      ensureSubscribed();
      return () => {
        listeners.delete(listener);
      };
    },
    async close(): Promise<void> {
      if (closed) return;
      closed = true;
      listeners.clear();
      if (subscriber.off) {
        subscriber.off("message", handleMessage);
        subscriber.off("error", handleError);
      } else {
        subscriber.removeListener?.("message", handleMessage);
        subscriber.removeListener?.("error", handleError);
      }
      if (ownsPublisher) {
        if (publisher.off) {
          publisher.off("error", handleError);
        } else {
          publisher.removeListener?.("error", handleError);
        }
      }
      if (subscribed) {
        subscribed = false;
        await subscriber.unsubscribe(channel).catch(() => {});
      }
      await Promise.allSettled([
        ownsPublisher ? quitWithTimeout(publisher) : Promise.resolve(),
        ownsSubscriber ? quitWithTimeout(subscriber) : Promise.resolve(),
      ]);
    },
  };
}
