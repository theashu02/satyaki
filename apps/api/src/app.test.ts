import { describe, expect, it, spyOn } from "bun:test";
import { app, eventHub } from "./index.js";
import { createApp } from "./app.js";
import { validateStartupEnv } from "./config/env.js";
import { createChatRoutes } from "./modules/compare/index.js";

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

  it("reports dependency readiness on /api/ready with 200 or 503", async () => {
    const readyApp = createApp({
      readinessChecks: {
        checkValkey: async () => "ok",
        checkDatabase: async () => "ok",
      },
    });
    const okRes = await readyApp.handle(new Request("http://localhost/api/ready"));
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({
      status: "ready",
      checks: { valkey: "ok", database: "ok" },
    });

    const degradedApp = createApp({
      readinessChecks: {
        checkValkey: async () => "failed",
        checkDatabase: async () => "ok",
      },
    });
    const failRes = await degradedApp.handle(
      new Request("http://localhost/api/ready"),
    );
    expect(failRes.status).toBe(503);
    expect(await failRes.json()).toEqual({
      status: "not_ready",
      checks: { valkey: "failed", database: "ok" },
    });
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

  it("streams single-model UIMessageStream chunks by default when MOCK_STREAM=true", async () => {
    const previousMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";

    try {
      const response = await app.fetch(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [
              {
                id: "u1",
                role: "user",
                parts: [
                  { type: "text", text: "Explain stateless SSE multiplexing" },
                ],
              },
            ],
          }),
        }),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "text/event-stream",
      );
      expect(response.headers.get("x-model-id")).toBe("openrouter/free");

      const body = await response.text();
      expect(body).toContain('"type":"text-delta"');
      expect(body).toContain("[openrouter/free]");
      expect(body).toContain('"type":"finish"');
    } finally {
      if (previousMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = previousMock;
      }
    }
  });

  it("streams a specific requested model via /api/chat", async () => {
    const previousMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";

    try {
      const response = await app.fetch(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [
              {
                id: "u1",
                role: "user",
                parts: [
                  { type: "text", text: "Explain UIMessageStream in chat mode" },
                ],
              },
            ],
            model: "google/gemini-2.5-flash-lite",
          }),
        }),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("x-model-id")).toBe(
        "google/gemini-2.5-flash-lite",
      );
      const body = await response.text();
      expect(body).toContain('"type":"text-delta"');
      expect(body).toContain("[google/gemini-2.5-flash-lite]");
      expect(body).toContain('"type":"finish"');
    } finally {
      if (previousMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = previousMock;
      }
    }
  });

  it("rejects empty messages and empty model ids on /api/chat", async () => {
    const emptyPromptResp = await app.fetch(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [] }),
      }),
    );

    expect(emptyPromptResp.status).toBe(422);

    const emptyModelResp = await app.fetch(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            {
              id: "u1",
              role: "user",
              parts: [{ type: "text", text: "Valid prompt" }],
            },
          ],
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

  it("streams search_status and search_results SSE events on /api/chat when webSearch is true", async () => {
    const previousMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";

    try {
      const testApp = createApp({
        chatRoutesPlugin: createChatRoutes({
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
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [
              {
                id: "u1",
                role: "user",
                parts: [{ type: "text", text: "Bun SSE streaming" }],
              },
            ],
            webSearch: true,
            searchMode: "advanced",
          }),
        }),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("x-model-id")).toBe("openrouter/free");
      const body = await response.text();
      expect(body).toContain('"type":"data-search-status"');
      expect(body).toContain('"type":"data-search-results"');
      expect(body).toContain('"mode":"advanced"');
      expect(body).toContain("https://example.org/spec");
      expect(body).toContain('"type":"text-delta"');
      expect(body).toContain('"type":"finish"');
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
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Request-Id": customId,
        },
        body: JSON.stringify({ messages: [] }),
      }),
    );
    expect(invalidRes.status).toBe(422);
    expect(await invalidRes.json()).toEqual({
      errorCode: "VALIDATION_ERROR",
      error: "Invalid request payload or parameters.",
      requestId: customId,
    });
  });

  it("emits structured HTTP access logs without leaking query parameters", async () => {
    const infoSpy = spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = spyOn(console, "warn").mockImplementation(() => {});

    try {
      const okRes = await app.fetch(
        new Request("http://localhost/api/health?token=super-secret", {
          headers: { "X-Request-Id": "req-log-ok" },
        }),
      );
      expect(okRes.status).toBe(200);

      const notFoundRes = await app.fetch(
        new Request("http://localhost/api/missing-endpoint?secret=abc", {
          headers: { "X-Request-Id": "req-log-404" },
        }),
      );
      expect(notFoundRes.status).toBe(404);

      // Elysia runs onAfterResponse asynchronously after yielding the Response.
      await Bun.sleep(10);

      const okLog = infoSpy.mock.calls
        .map(([line]) => JSON.parse(String(line)) as Record<string, unknown>)
        .find((entry) => entry.requestId === "req-log-ok");
      expect(okLog).toMatchObject({
        level: "info",
        service: "satyaki-api",
        message: "HTTP request completed",
        requestId: "req-log-ok",
        method: "GET",
        path: "/api/health",
        status: 200,
      });
      expect(typeof okLog?.durationMs).toBe("number");
      expect(JSON.stringify(okLog)).not.toContain("super-secret");

      const warnLog = warnSpy.mock.calls
        .map(([line]) => JSON.parse(String(line)) as Record<string, unknown>)
        .find((entry) => entry.requestId === "req-log-404");
      expect(warnLog).toMatchObject({
        level: "warn",
        service: "satyaki-api",
        message: "HTTP request completed",
        requestId: "req-log-404",
        method: "GET",
        path: "/api/missing-endpoint",
        status: 404,
      });
      expect(JSON.stringify(warnLog)).not.toContain("secret=abc");
    } finally {
      infoSpy.mockRestore();
      warnSpy.mockRestore();
    }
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
