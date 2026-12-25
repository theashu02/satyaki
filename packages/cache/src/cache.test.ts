import { describe, expect, it } from "bun:test";
import { EventEmitter } from "node:events";
import {
  checkRateLimit,
  createValkeyPubSub,
  getPromptCache,
  pingValkey,
  setPromptCache,
  type ValkeyPubClient,
  type ValkeySubClient,
} from "./index.js";

describe("@satyaki/cache", () => {
  it("pings Valkey and returns false on error or timeout", async () => {
    expect(await pingValkey({ ping: async () => "PONG" }, 500)).toBe(true);
    expect(
      await pingValkey(
        {
          ping: async () => {
            throw new Error("ECONNREFUSED");
          },
        },
        500,
      ),
    ).toBe(false);
    expect(
      await pingValkey(
        {
          ping: () => new Promise(() => {}),
        },
        20,
      ),
    ).toBe(false);
  });

  it("publishes and delivers JSON payloads via createValkeyPubSub and ignores corrupt messages", async () => {
    const emitter = new EventEmitter();
    const published: Array<{ channel: string; message: string }> = [];
    const errors: Error[] = [];
    let unsubscribed = false;

    const publisher: ValkeyPubClient = {
      async publish(channel, message) {
        published.push({ channel, message });
        emitter.emit("message", channel, message);
        return 1;
      },
      async quit() {
        return "OK";
      },
    };

    const subscriber: ValkeySubClient = {
      async subscribe() {
        return 1;
      },
      async unsubscribe() {
        unsubscribed = true;
        return 0;
      },
      on(event, listener) {
        emitter.on(event, listener as (...args: unknown[]) => void);
        return subscriber;
      },
      off(event, listener) {
        emitter.off(event, listener as (...args: unknown[]) => void);
        return subscriber;
      },
      async quit() {
        return "OK";
      },
    };

    const pubsub = createValkeyPubSub<{ id: string }>({
      channel: "satyaki:test",
      publisher,
      subscriber,
      onError: (err) => errors.push(err),
    });

    const received: Array<{ id: string }> = [];
    pubsub.subscribe((payload) => received.push(payload));

    await pubsub.publish({ id: "evt-1" });
    emitter.emit("message", "satyaki:test", "{not-json");
    emitter.emit("message", "other:channel", '{"id":"ignored"}');

    expect(published).toHaveLength(1);
    expect(received).toEqual([{ id: "evt-1" }]);
    expect(errors).toHaveLength(1);

    await pubsub.close();
    expect(unsubscribed).toBe(true);
  });

  it("enforces fixed-window rate limits and caches JSON prompts", async () => {
    const counters = new Map<string, number>();
    const kv = new Map<string, string>();
    const fakeClient = {
      async eval(_script: string, _numKeys: number, key: string) {
        const next = (counters.get(key) ?? 0) + 1;
        counters.set(key, next);
        return next;
      },
      async get(key: string) {
        return kv.get(key) ?? null;
      },
      async set(key: string, value: string) {
        kv.set(key, value);
        return "OK";
      },
    } as unknown as Parameters<typeof checkRateLimit>[0];

    expect(await checkRateLimit(fakeClient, "k1", 2, 60)).toEqual({
      allowed: true,
      limit: 2,
      remaining: 1,
    });
    expect(await checkRateLimit(fakeClient, "k1", 2, 60)).toEqual({
      allowed: true,
      limit: 2,
      remaining: 0,
    });
    expect(await checkRateLimit(fakeClient, "k1", 2, 60)).toEqual({
      allowed: false,
      limit: 2,
      remaining: 0,
    });

    await setPromptCache(fakeClient, "prompt:1", { ok: true }, 30);
    expect(await getPromptCache<{ ok: boolean }>(fakeClient, "prompt:1")).toEqual({
      ok: true,
    });
  });
});
