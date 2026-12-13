import { afterEach, describe, expect, it } from "bun:test";
import { generateImageWithCloudflare } from "@satyaki/ai";
import type { ImageStreamEvent } from "@satyaki/types";
import { createApp } from "../app.js";
import { createImagesRoutes } from "../modules/images/index.js";

const originalFetch = globalThis.fetch;
const originalAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const originalApiToken = process.env.CLOUDFLARE_API_TOKEN;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalAccountId === undefined) {
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
  } else {
    process.env.CLOUDFLARE_ACCOUNT_ID = originalAccountId;
  }
  if (originalApiToken === undefined) {
    delete process.env.CLOUDFLARE_API_TOKEN;
  } else {
    process.env.CLOUDFLARE_API_TOKEN = originalApiToken;
  }
});

function parseSseDataEvents(raw: string): ImageStreamEvent[] {
  return raw
    .split(/\r?\n\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const dataLines = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart());
      return JSON.parse(dataLines.join("\n")) as ImageStreamEvent;
    });
}

describe("POST /api/images/generate", () => {
  it("streams refining -> generating -> uploading -> complete events with CORS headers", async () => {
    const capturedCalls: {
      prompt?: string;
      steps?: number;
      key?: string;
      contentType?: string;
    } = {};

    const testApp = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        refinePrompt: async (rawPrompt) => `Cinematic matte painting: ${rawPrompt}`,
        generateImage: async (refinedPrompt, steps) => {
          capturedCalls.prompt = refinedPrompt;
          capturedCalls.steps = steps;
          return {
            buffer: Buffer.from("fake-jpeg-bytes"),
            contentType: "image/jpeg",
          };
        },
        uploadImage: async (_buffer, key, contentType) => {
          capturedCalls.key = key;
          capturedCalls.contentType = contentType;
          return `http://localhost:9000/generated-images/${key}`;
        },
      }),
    });

    const response = await testApp.fetch(
      new Request("http://localhost/api/images/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          prompt: "A snowy cabin under aurora borealis",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain(
      "text/event-stream",
    );
    expect(response.headers.get("access-control-allow-origin")).toBe(
      "http://localhost:3000",
    );

    const events = parseSseDataEvents(await response.text());
    expect(events.map((e) => e.stage)).toEqual([
      "refining",
      "generating",
      "uploading",
      "complete",
    ]);

    const completeEvent = events[3];
    expect(completeEvent?.stage).toBe("complete");
    if (completeEvent?.stage === "complete") {
      expect(completeEvent.key).toMatch(/^generations\/[a-f0-9-]+\.jpg$/);
      expect(completeEvent.imageUrl).toBe(
        `http://localhost:9000/generated-images/${completeEvent.key}`,
      );
      expect(completeEvent.originalPrompt).toBe(
        "A snowy cabin under aurora borealis",
      );
      expect(completeEvent.refinedPrompt).toBe(
        "Cinematic matte painting: A snowy cabin under aurora borealis",
      );
    }

    expect(capturedCalls.steps).toBe(4);
    expect(capturedCalls.contentType).toBe("image/jpeg");
  });

  it("emits a sanitized SSE error event when generation fails", async () => {
    const testApp = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        refinePrompt: async (rawPrompt) => rawPrompt,
        generateImage: async () => {
          throw new Error(
            "Upstream failure with Authorization: Bearer cfut_secret_token_value_12345",
          );
        },
        uploadImage: async () => "http://localhost:9000/generated-images/unused.jpg",
      }),
    });

    const response = await testApp.fetch(
      new Request("http://localhost/api/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Sunset ridge" }),
      }),
    );

    expect(response.status).toBe(200);
    const events = parseSseDataEvents(await response.text());
    expect(events.map((e) => e.stage)).toEqual([
      "refining",
      "generating",
      "error",
    ]);

    const errorEvent = events[2];
    expect(errorEvent?.stage).toBe("error");
    if (errorEvent?.stage === "error") {
      expect(errorEvent.message).not.toContain("cfut_secret_token_value_12345");
      expect(errorEvent.message).toContain("[redacted]");
    }
  });

  it("rejects empty prompt strings via TypeBox validation", async () => {
    const testApp = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        refinePrompt: async (p) => p,
        generateImage: async () => ({
          buffer: Buffer.from("ok"),
          contentType: "image/jpeg",
        }),
        uploadImage: async () => "http://localhost:9000/generated-images/x.jpg",
      }),
    });

    const response = await testApp.fetch(
      new Request("http://localhost/api/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "" }),
      }),
    );

    expect(response.status).toBe(422);
  });

  it("aborts upstream generation immediately when the client disconnects", async () => {
    let generateStarted = false;
    let upstreamAborted = false;

    const testApp = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        refinePrompt: async (raw) => raw,
        generateImage: async (_prompt, _steps, options) => {
          generateStarted = true;
          await new Promise<void>((resolve) => {
            if (options?.abortSignal?.aborted) {
              upstreamAborted = true;
              resolve();
              return;
            }
            const timer = setTimeout(resolve, 2_000);
            options?.abortSignal?.addEventListener(
              "abort",
              () => {
                clearTimeout(timer);
                upstreamAborted = true;
                resolve();
              },
              { once: true },
            );
          });
          return { buffer: Buffer.from("cancelled"), contentType: "image/jpeg" };
        },
        uploadImage: async () => "http://localhost:9000/generated-images/never.jpg",
      }),
    });

    const server = Bun.serve({ port: 0, fetch: testApp.fetch });
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

    try {
      const controller = new AbortController();
      const response = await fetch(
        new URL("/api/images/generate", server.url),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: "Cancel me mid generation" }),
          signal: controller.signal,
        },
      );

      reader = response.body?.getReader();
      expect(reader).toBeDefined();
      await reader?.read();
      for (let i = 0; i < 20 && !generateStarted; i += 1) {
        await Bun.sleep(10);
      }

      expect(generateStarted).toBe(true);
      expect(upstreamAborted).toBe(false);

      controller.abort();
      await reader?.cancel().catch(() => {});
      await Bun.sleep(30);

      expect(upstreamAborted).toBe(true);
    } finally {
      server.stop(true);
    }
  });
});

describe("generateImageWithCloudflare", () => {
  it("throws a clear error when Cloudflare credentials are missing", async () => {
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.CLOUDFLARE_API_TOKEN;

    await expect(generateImageWithCloudflare("a lighthouse")).rejects.toThrow(
      "Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN",
    );
  });

  it("throws daily quota message on HTTP 429", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "acc_test";
    process.env.CLOUDFLARE_API_TOKEN = "cfut_test_token";

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false }), {
        status: 429,
      })) as unknown as typeof fetch;

    await expect(
      generateImageWithCloudflare("a mountain lake"),
    ).rejects.toThrow(
      "Daily free Cloudflare Workers AI quota reached. Resets at 00:00 UTC.",
    );
  });

  it("decodes Base64 JPEG payload into Buffer", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "acc_test";
    process.env.CLOUDFLARE_API_TOKEN = "cfut_test_token";
    const expectedBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    let capturedUrl = "";
    let capturedBody = "";

    globalThis.fetch = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      capturedUrl = String(input);
      capturedBody = String(init?.body ?? "");
      return new Response(
        JSON.stringify({
          success: true,
          result: { image: expectedBytes.toString("base64") },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const result = await generateImageWithCloudflare("vivid neon rain", 4);
    expect(capturedUrl).toContain(
      "accounts/acc_test/ai/run/@cf/black-forest-labs/flux-1-schnell",
    );
    expect(JSON.parse(capturedBody)).toEqual({
      prompt: "vivid neon rain",
      steps: 4,
    });
    expect(result.contentType).toBe("image/jpeg");
    expect(result.buffer.equals(expectedBytes)).toBe(true);
  });
});
