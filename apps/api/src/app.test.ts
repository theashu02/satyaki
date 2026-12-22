import { describe, expect, it } from "bun:test";
import { app, eventHub } from "./index.js";
import { createApp } from "./app.js";
import { validateStartupEnv } from "./config/env.js";
import { createCompareRoutes } from "./modules/compare/index.js";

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

  it("streams single-model SSE events by default when MOCK_STREAM=true", async () => {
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
      expect(body.match(/event: model_done/g)).toHaveLength(1);
      expect(body).toContain('"modelId":"openrouter/free"');
      expect(body).toContain("event: done");
    } finally {
      if (previousMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = previousMock;
      }
    }
  });

  it("streams a specific requested model via /api/compare", async () => {
    const previousMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";

    try {
      const response = await app.fetch(
        new Request("http://localhost/api/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: "Explain SSE in single chat mode",
            model: "google/gemini-2.5-flash-lite",
          }),
        }),
      );

      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain("event: model_delta");
      expect(body.match(/event: model_done/g)).toHaveLength(1);
      expect(body).toContain('"modelId":"google/gemini-2.5-flash-lite"');
      expect(body).toContain("event: done");
    } finally {
      if (previousMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = previousMock;
      }
    }
  });

  it("rejects empty prompts and empty model ids on /api/compare", async () => {
    const emptyPromptResp = await app.fetch(
      new Request("http://localhost/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "" }),
      }),
    );

    expect(emptyPromptResp.status).toBe(422);

    const emptyModelResp = await app.fetch(
      new Request("http://localhost/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "Valid prompt",
          model: "",
        }),
      }),
    );

    expect(emptyModelResp.status).toBe(422);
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

  it("propagates X-Request-Id and returns consistent JSON error envelopes", async () => {
    const customId = "req-correlation-123";
    const okRes = await app.fetch(
      new Request("http://localhost/api/health", {
        headers: { "X-Request-Id": customId },
      }),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("x-request-id")).toBe(customId);

    const notFoundRes = await app.fetch(
      new Request("http://localhost/api/does-not-exist"),
    );
    expect(notFoundRes.status).toBe(404);
    const notFoundRequestId = notFoundRes.headers.get("x-request-id");
    expect(notFoundRequestId).toBeTruthy();
    expect(await notFoundRes.json()).toEqual({
      errorCode: "NOT_FOUND",
      error: "Route not found.",
      requestId: notFoundRequestId,
    });

    const invalidRes = await app.fetch(
      new Request("http://localhost/api/compare", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Request-Id": customId,
        },
        body: JSON.stringify({ prompt: "" }),
      }),
    );
    expect(invalidRes.status).toBe(422);
    expect(await invalidRes.json()).toEqual({
      errorCode: "VALIDATION_ERROR",
      error: "Invalid request payload or parameters.",
      requestId: customId,
    });
  });

  it("validates startup environment variables and rejects partial S3 configuration", () => {
    const s3Keys = [
      "S3_ENDPOINT",
      "S3_ACCESS_KEY_ID",
      "S3_SECRET_ACCESS_KEY",
      "S3_BUCKET",
      "S3_PUBLIC_URL",
    ] as const;
    const saved = new Map<string, string | undefined>();
    for (const key of s3Keys) {
      saved.set(key, process.env[key]);
      delete process.env[key];
    }

    try {
      expect(() => validateStartupEnv()).not.toThrow();

      process.env.S3_ENDPOINT = "https://s3.example.com";
      expect(() => validateStartupEnv()).toThrow("Incomplete S3 configuration");
    } finally {
      for (const key of s3Keys) {
        const value = saved.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
