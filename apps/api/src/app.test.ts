import { describe, expect, it } from "bun:test";
import { app, eventHub } from "./index.js";
import { createApp } from "./app.js";
import { createCompareRoutes } from "./modules/compare/compare.routes.js";

describe("API routes", () => {
  it("reports health on /api/health", async () => {
    const server = Bun.serve({ port: 0, fetch: app.fetch });

    try {
      const response = await fetch(new URL("/api/health", server.url));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok" });
    } finally {
      server.stop(true);
    }
  });

  it("allows the local web app to make credentialed requests", async () => {
    for (const origin of ["http://localhost:3000", "http://127.0.0.1:3000"]) {
      const response = await app.fetch(
        new Request("http://localhost/api/health", {
          headers: { Origin: origin },
        }),
      );

      expect(response.headers.get("access-control-allow-origin")).toBe(origin);
      expect(response.headers.get("access-control-allow-credentials")).toBe(
        "true",
      );
    }
  });

  it("streams events to SSE clients on /api/events", async () => {
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

    try {
      const response = await fetch(new URL("/api/events", server.url));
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

  it("multiplexes SSE events and blind judge rankings when MOCK_STREAM=true", async () => {
    const previousMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";

    try {
      const response = await app.fetch(
        new Request("http://localhost/api/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: "Explain stateless SSE multiplexing",
          }),
        }),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "text/event-stream",
      );

      const body = await response.text();
      expect(body).toContain("event: model_delta");
      expect(body.match(/event: model_done/g)).toHaveLength(3);
      expect(body).toContain("event: judge_start");
      expect(body).toContain("event: judge_result");
      expect(body).toContain("event: done");
    } finally {
      if (previousMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = previousMock;
      }
    }
  });

  it("streams a single model without blind judge evaluation when 1 model is provided", async () => {
    const previousMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";

    try {
      const response = await app.fetch(
        new Request("http://localhost/api/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: "Explain SSE in single chat mode",
            models: ["google/gemini-2.5-flash-lite"],
          }),
        }),
      );

      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain("event: model_delta");
      expect(body.match(/event: model_done/g)).toHaveLength(1);
      expect(body).not.toContain("event: judge_start");
      expect(body).not.toContain("event: judge_result");
      expect(body).toContain("event: done");
    } finally {
      if (previousMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = previousMock;
      }
    }
  });

  it("rejects empty prompts and out-of-range model counts on /api/compare", async () => {
    const emptyPromptResp = await app.fetch(
      new Request("http://localhost/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "" }),
      }),
    );

    expect(emptyPromptResp.status).toBe(422);

    const tooManyModelsResp = await app.fetch(
      new Request("http://localhost/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "Valid prompt",
          models: ["m1", "m2", "m3", "m4"],
        }),
      }),
    );

    expect(tooManyModelsResp.status).toBe(422);
  });

  it("does not grant credentialed CORS access to untrusted origins", async () => {
    const response = await app.fetch(
      new Request("http://localhost/api/health", {
        headers: { Origin: "https://untrusted.example.com" },
      }),
    );

    expect(response.headers.get("access-control-allow-origin")).not.toBe(
      "https://untrusted.example.com",
    );
  });

  it("streams search_status and search_results SSE events on /api/compare when webSearch is true", async () => {
    const previousMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";

    try {
      const testApp = createApp({
        compareRoutesPlugin: createCompareRoutes({
          searchProvider: {
            id: "route-stub",
            available: () => true,
            async search({ query }) {
              return {
                sources: [
                  {
                    url: "https://example.org/spec",
                    title: `Spec for ${query}`,
                    snippet: "Verified snippet",
                    publishedAt: "2026-12-01",
                  },
                ],
                truncated: false,
              };
            },
          },
        }),
      });

      const response = await testApp.fetch(
        new Request("http://localhost/api/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: "Bun SSE streaming",
            webSearch: true,
            searchMode: "advanced",
          }),
        }),
      );

      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain("event: search_status");
      expect(body).toContain("event: search_results");
      expect(body).toContain('"mode":"advanced"');
      expect(body).toContain('"modelId":"openrouter/free"');
      expect(body).toContain("https://example.org/spec");
      expect(body).toContain("event: model_delta");
      expect(body).toContain("event: done");
    } finally {
      if (previousMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = previousMock;
      }
    }
  });
});
