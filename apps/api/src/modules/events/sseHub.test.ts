import { describe, expect, it } from "bun:test";
import { createSseHub } from "./sse-hub.js";

describe("createSseHub", () => {
  it("broadcasts events and removes cancelled subscribers", async () => {
    const hub = createSseHub();
    const firstReader = hub.subscribe().getReader();
    const secondReader = hub.subscribe().getReader();

    expect(hub.subscriberCount).toBe(2);
    await firstReader.read();
    await secondReader.read();
    hub.publish({
      event: "run.started",
      id: "run-1",
      data: { runId: "run-1" },
    });

    const first = await firstReader.read();
    const second = await secondReader.read();

    expect(new TextDecoder().decode(first.value)).toContain(
      'id: run-1\nevent: run.started\ndata: {"runId":"run-1"}',
    );
    expect(new TextDecoder().decode(second.value)).toBe(
      new TextDecoder().decode(first.value),
    );

    await firstReader.cancel();
    await secondReader.cancel();
    expect(hub.subscriberCount).toBe(0);
  });

  it("rejects event fields that could inject SSE lines", () => {
    const hub = createSseHub();

    expect(() =>
      hub.publish({ event: "run.started\nid: forged", data: {} }),
    ).toThrow("SSE event names must not contain line breaks");
    expect(() =>
      hub.publish({
        event: "run.started",
        id: "run-1\r\nid: forged",
        data: {},
      }),
    ).toThrow("SSE event IDs must not contain line breaks or null bytes");
  });

  it("closes and clears all active subscribers on closeAll", () => {
    const hub = createSseHub();
    const reader = hub.subscribe().getReader();

    expect(hub.subscriberCount).toBe(1);
    hub.closeAll();
    expect(hub.subscriberCount).toBe(0);
    reader.releaseLock();
  });

  it("removes aborted subscribers immediately and enforces maxSubscribers capacity", () => {
    const hub = createSseHub({ maxSubscribers: 2 });
    const ac1 = new AbortController();
    const ac2 = new AbortController();

    const r1 = hub.subscribe(ac1.signal).getReader();
    const r2 = hub.subscribe(ac2.signal).getReader();
    expect(hub.subscriberCount).toBe(2);

    expect(() => hub.subscribe()).toThrow(
      "Maximum concurrent SSE subscriber capacity reached.",
    );

    ac1.abort();
    expect(hub.subscriberCount).toBe(1);

    const r3 = hub.subscribe().getReader();
    expect(hub.subscriberCount).toBe(2);

    hub.closeAll();
    r1.releaseLock();
    r2.releaseLock();
    r3.releaseLock();
  });
});
