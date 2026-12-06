import { describe, expect, it } from "bun:test";
import { app, eventHub } from "./app.js";

describe("API routes", () => {
  it("reports health", async () => {
    const server = Bun.serve({ port: 0, fetch: app.fetch });

    try {
      const response = await fetch(new URL("/health", server.url));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok" });
    } finally {
      server.stop(true);
    }
  });

  it("streams events to SSE clients", async () => {
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

    try {
      const response = await fetch(new URL("/events", server.url));
      expect(response.headers.get("content-type")).toContain(
        "text/event-stream",
      );
      reader = response.body?.getReader();

      if (!reader) {
        throw new Error("SSE route returned no response stream");
      }

      await reader.read();
      eventHub.publish({ event: "run.started", data: { runId: "run-1" } });
      const event = await reader.read();

      expect(new TextDecoder().decode(event.value)).toContain(
        'event: run.started\ndata: {"runId":"run-1"}',
      );
    } finally {
      await reader?.cancel();
      server.stop(true);
    }
  });
});
