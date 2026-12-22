import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { generateImageWithCloudflare } from "@satyaki/ai";
import { SqliteImageCatalog } from "@satyaki/db/images";
import type { GeneratedImageRecord, ImageStreamEvent } from "@satyaki/types";
import { createApp } from "../app.js";
import { createSignedSessionToken } from "../common/auth/pdf-session.js";
import { createMemoryImageCatalog, createImagesRoutes } from "../modules/images/index.js";
import { createConcurrencySemaphore } from "../modules/images/service.js";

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
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(response.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");

    const events = parseSseDataEvents(await response.text());
    expect(events.map((e) => e.stage)).toEqual(["refining", "generating", "uploading", "complete"]);

    const completeEvent = events[3];
    expect(completeEvent?.stage).toBe("complete");
    if (completeEvent?.stage === "complete") {
      expect(completeEvent.key).toMatch(/^generations\/[a-f0-9-]+\.jpg$/);
      expect(completeEvent.imageUrl).toBe(
        `http://localhost:9000/generated-images/${completeEvent.key}`,
      );
      expect(completeEvent.originalPrompt).toBe("A snowy cabin under aurora borealis");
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
    expect(events.map((e) => e.stage)).toEqual(["refining", "generating", "error"]);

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
      const response = await fetch(new URL("/api/images/generate", server.url), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Cancel me mid generation" }),
        signal: controller.signal,
      });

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

    await expect(generateImageWithCloudflare("a mountain lake")).rejects.toThrow(
      "Daily free Cloudflare Workers AI quota reached. Resets at 00:00 UTC.",
    );
  });

  it("decodes Base64 JPEG payload into Buffer", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "acc_test";
    process.env.CLOUDFLARE_API_TOKEN = "cfut_test_token";
    const expectedBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    let capturedUrl = "";
    let capturedBody = "";

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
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
    expect(capturedUrl).toContain("accounts/acc_test/ai/run/@cf/black-forest-labs/flux-1-schnell");
    expect(JSON.parse(capturedBody)).toEqual({
      prompt: "vivid neon rain",
      steps: 4,
    });
    expect(result.contentType).toBe("image/jpeg");
    expect(result.buffer.equals(expectedBytes)).toBe(true);
  });

  it("retries transient 503 once and detects PNG content type from magic bytes", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "acc_test";
    process.env.CLOUDFLARE_API_TOKEN = "cfut_test_token";
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    let attempts = 0;

    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      attempts += 1;
      if (attempts === 1) {
        return new Response("upstream unavailable", { status: 503 });
      }
      expect(JSON.parse(String(init?.body ?? "{}"))).toEqual({
        prompt: "minimal ceramic bowl",
        steps: 6,
        seed: 42,
      });
      return new Response(
        JSON.stringify({
          success: true,
          result: { image: pngBytes.toString("base64") },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const result = await generateImageWithCloudflare("minimal ceramic bowl", 6, {
      seed: 42,
    });
    expect(attempts).toBe(2);
    expect(result.contentType).toBe("image/png");
    expect(result.buffer.equals(pngBytes)).toBe(true);
  });

  it("retries once with a fresh timeout budget when the first attempt times out", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "acc_test";
    process.env.CLOUDFLARE_API_TOKEN = "cfut_test_token";
    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    let attempts = 0;

    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      attempts += 1;
      if (attempts === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(init.signal?.reason ?? new DOMException("Timed out", "TimeoutError")),
            { once: true },
          );
        });
      }
      return new Response(
        JSON.stringify({
          success: true,
          result: { image: jpegBytes.toString("base64") },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const result = await generateImageWithCloudflare("neon billboard", 4, {
      timeoutMs: 30,
    });
    expect(attempts).toBe(2);
    expect(result.contentType).toBe("image/jpeg");
    expect(result.buffer.equals(jpegBytes)).toBe(true);
  });
});

describe("Image history, download, and delete routes", () => {
  it("lists, retrieves, downloads, and deletes generated images with aspectRatio preserved", async () => {
    const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
    const catalog = createMemoryImageCatalog();
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xde, 0xad]);
    let capturedAspectRatio: string | undefined;

    const testApp = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        catalog,
        refinePrompt: async (rawPrompt, options) => {
          capturedAspectRatio = options?.aspectRatio;
          return `Refined: ${rawPrompt}`;
        },
        generateImage: async () => ({
          buffer: pngBytes,
          contentType: "image/png",
        }),
        uploadImage: async (buffer, key, contentType = "image/jpeg") => {
          objects.set(key, { bytes: new Uint8Array(buffer), contentType });
          return `http://localhost:9000/generated-images/${key}`;
        },
        readImage: async (key) => objects.get(key) ?? null,
        deleteImage: async (key) => {
          objects.delete(key);
        },
      }),
    });

    const genRes = await testApp.fetch(
      new Request("http://localhost/api/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "Botanical glass atrium",
          steps: 6,
          aspectRatio: "16:9",
          seed: 7,
        }),
      }),
    );

    expect(genRes.status).toBe(200);
    const events = parseSseDataEvents(await genRes.text());
    const complete = events.find((e) => e.stage === "complete");
    expect(complete?.stage).toBe("complete");
    expect(capturedAspectRatio).toBe("16:9");

    if (complete?.stage !== "complete") {
      throw new Error("Expected complete event");
    }
    expect(complete.key).toMatch(/^generations\/[a-f0-9-]+\.png$/);
    expect(complete.aspectRatio).toBe("16:9");
    expect(complete.steps).toBe(6);
    expect(complete.seed).toBe(7);

    const listRes = await testApp.fetch(new Request("http://localhost/api/images"));
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      items: Array<{ id: string; aspectRatio: string }>;
      total: number;
    };
    expect(listBody.total).toBe(1);
    expect(listBody.items[0]?.id).toBe(complete.id);
    expect(listBody.items[0]?.aspectRatio).toBe("16:9");

    const getRes = await testApp.fetch(new Request(`http://localhost/api/images/${complete.id}`));
    expect(getRes.status).toBe(200);

    const downloadRes = await testApp.fetch(
      new Request(`http://localhost/api/images/${complete.id}/download`),
    );
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get("content-type")).toBe("image/png");
    expect(downloadRes.headers.get("content-disposition")).toContain(
      'attachment; filename="satyaki-botanical-glass-atrium.png"',
    );
    const downloadedBytes = new Uint8Array(await downloadRes.arrayBuffer());
    expect(Buffer.from(downloadedBytes).equals(pngBytes)).toBe(true);

    const deleteRes = await testApp.fetch(
      new Request(`http://localhost/api/images/${complete.id}`, {
        method: "DELETE",
      }),
    );
    expect(deleteRes.status).toBe(200);
    expect(objects.size).toBe(0);

    const afterDeleteRes = await testApp.fetch(
      new Request(`http://localhost/api/images/${complete.id}`),
    );
    expect(afterDeleteRes.status).toBe(404);
  });

  it("keeps records private to the signed session owner", async () => {
    const secret = "image-test-secret-at-least-32-characters";
    const catalog = createMemoryImageCatalog();
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const objects = new Map<string, Uint8Array>();
    const testApp = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        sessionSecret: secret,
        catalog,
        refinePrompt: async (prompt) => prompt,
        generateImage: async () => ({ buffer: bytes, contentType: "image/jpeg" }),
        uploadImage: async (buffer, key) => {
          objects.set(key, buffer);
          return `http://localhost:9000/${key}`;
        },
        readImage: async (key) => {
          const stored = objects.get(key);
          return stored ? { bytes: stored, contentType: "image/jpeg" } : null;
        },
        deleteImage: async (key) => {
          objects.delete(key);
        },
      }),
    });
    const auth = (ownerId: string) => ({
      Authorization: `Bearer ${createSignedSessionToken(ownerId, secret)}`,
    });

    const generated = await testApp.fetch(
      new Request("http://localhost/api/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth("alice") },
        body: JSON.stringify({ prompt: "Alice's private image" }),
      }),
    );
    const complete = parseSseDataEvents(await generated.text()).find(
      (event) => event.stage === "complete",
    );
    if (complete?.stage !== "complete") throw new Error("Image generation did not complete");

    const list = async (ownerId: string) =>
      testApp.fetch(new Request("http://localhost/api/images", { headers: auth(ownerId) }));
    expect(((await (await list("alice")).json()) as { total: number }).total).toBe(1);
    expect(((await (await list("bob")).json()) as { total: number }).total).toBe(0);

    for (const suffix of ["", "/file", "/download"]) {
      const response = await testApp.fetch(
        new Request(`http://localhost/api/images/${complete.id}${suffix}`, {
          headers: auth("bob"),
        }),
      );
      expect(response.status).toBe(404);
    }
    const forbiddenDelete = await testApp.fetch(
      new Request(`http://localhost/api/images/${complete.id}`, {
        method: "DELETE",
        headers: auth("bob"),
      }),
    );
    expect(forbiddenDelete.status).toBe(404);
    expect((await list("alice")).status).toBe(200);

    const invalidSession = await testApp.fetch(
      new Request("http://localhost/api/images", { headers: { Authorization: "Bearer invalid" } }),
    );
    expect(invalidSession.status).toBe(401);
  });

  it("does not report completion when the catalog write fails", async () => {
    const secret = "image-test-secret-at-least-32-characters";
    const catalog = createMemoryImageCatalog();
    const original: GeneratedImageRecord = {
      id: crypto.randomUUID(),
      key: "generations/existing.jpg",
      imageUrl: "http://localhost/existing.jpg",
      originalPrompt: "existing",
      refinedPrompt: "existing",
      aspectRatio: "1:1",
      steps: 4,
      contentType: "image/jpeg",
      createdAt: Date.now(),
    };
    await catalog.upsert("alice", original);
    let cleanedKey: string | null = null;
    const testApp = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        sessionSecret: secret,
        catalog: {
          ...catalog,
          upsert: async () => {
            throw new Error("catalog unavailable");
          },
        },
        refinePrompt: async (prompt) => prompt,
        generateImage: async () => ({
          buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
          contentType: "image/jpeg",
        }),
        uploadImage: async (_buffer, key) => `http://localhost/${key}`,
        deleteImage: async (key) => {
          cleanedKey = key;
        },
      }),
    });

    const response = await testApp.fetch(
      new Request("http://localhost/api/images/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${createSignedSessionToken("alice", secret)}`,
        },
        body: JSON.stringify({ prompt: "new image" }),
      }),
    );
    const events = parseSseDataEvents(await response.text());
    expect(events.at(-1)?.stage).toBe("error");
    expect(cleanedKey).toMatch(/^generations\/[a-f0-9-]+\.jpg$/);
    expect((await catalog.list("alice")).items).toEqual([original]);
  });
});

describe("SQLite image catalog", () => {
  it("makes writes visible to a second instance without reloading an index", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "satyaki-images-"));
    const filename = path.join(dir, "catalog.sqlite");
    const first = new SqliteImageCatalog(filename);
    const second = new SqliteImageCatalog(filename);
    try {
      expect((await second.list("alice")).total).toBe(0);
      const record: GeneratedImageRecord = {
        id: crypto.randomUUID(),
        key: "generations/test.jpg",
        imageUrl: "http://localhost/test.jpg",
        originalPrompt: "test",
        refinedPrompt: "test",
        aspectRatio: "1:1",
        steps: 4,
        contentType: "image/jpeg",
        createdAt: Date.now(),
      };
      await first.upsert("alice", record);
      expect((await second.list("alice")).items).toEqual([record]);
      expect((await second.list("bob")).total).toBe(0);
      expect(await second.get("bob", record.id)).toBeNull();
      expect(await second.remove("bob", record.id)).toBeNull();
      expect(await first.get("alice", record.id)).toEqual(record);
    } finally {
      first.close();
      second.close();
      unlinkSync(filename);
      rmdirSync(dir);
    }
  });
});

describe("GET /api/images/templates", () => {
  it("serves public template catalog with cache headers and filters by category", async () => {
    const originalCdn = process.env.IMAGE_TEMPLATES_CDN_URL;
    try {
      delete process.env.IMAGE_TEMPLATES_CDN_URL;
      const testApp = createApp({
        imagesRoutesPlugin: createImagesRoutes({
          sessionSecret: "image-test-secret-at-least-32-characters",
        }),
      });

      const allRes = await testApp.fetch(
        new Request("http://localhost/api/images/templates"),
      );
      expect(allRes.status).toBe(200);
      expect(allRes.headers.get("cache-control")).toContain("public, max-age=300");
      const allBody = (await allRes.json()) as {
        categories: Array<{ id: string }>;
        defaultPalette: { base: string };
        items: Array<{ id: string; imageSrc: string; featured?: boolean }>;
        total: number;
      };
      expect(allBody.total).toBeGreaterThanOrEqual(8);
      expect(allBody.items.length).toBe(allBody.total);
      expect(allBody.categories.length).toBe(5);
      expect(allBody.defaultPalette.base).toBeTruthy();
      expect(allBody.items[0]?.imageSrc).toStartWith("/images/templates/");

      const featuredRes = await testApp.fetch(
        new Request("http://localhost/api/images/templates?category=featured"),
      );
      expect(featuredRes.status).toBe(200);
      const featuredBody = (await featuredRes.json()) as {
        items: Array<{ featured?: boolean }>;
        total: number;
      };
      expect(featuredBody.total).toBeGreaterThan(0);
      expect(featuredBody.total).toBeLessThan(allBody.total);
      expect(featuredBody.items.every((item) => item.featured)).toBe(true);

      process.env.IMAGE_TEMPLATES_CDN_URL = "https://cdn.example.com/templates/";
      const cdnRes = await testApp.fetch(
        new Request("http://localhost/api/images/templates?category=design"),
      );
      expect(cdnRes.status).toBe(200);
      const cdnBody = (await cdnRes.json()) as {
        items: Array<{ imageSrc: string }>;
      };
      expect(cdnBody.items[0]?.imageSrc).toMatch(
        /^https:\/\/cdn\.example\.com\/templates\/[^/]+\.jpg$/,
      );
    } finally {
      if (originalCdn === undefined) {
        delete process.env.IMAGE_TEMPLATES_CDN_URL;
      } else {
        process.env.IMAGE_TEMPLATES_CDN_URL = originalCdn;
      }
    }
  });
});

describe("createConcurrencySemaphore", () => {
  it("enforces FIFO concurrency, cleans up aborted waiters, and rejects overflow beyond maxQueueSize", async () => {
    const acquire = createConcurrencySemaphore(1, 1);
    const ac1 = new AbortController();
    const ac2 = new AbortController();
    const ac3 = new AbortController();

    const releaseFirst = await acquire(ac1.signal);
    const secondPromise = acquire(ac2.signal);

    await expect(acquire(ac3.signal)).rejects.toThrow(
      "Image generation queue is currently full.",
    );

    ac2.abort();
    await expect(secondPromise).rejects.toThrow();

    const ac4 = new AbortController();
    const fourthPromise = acquire(ac4.signal);
    releaseFirst();
    const releaseFourth = await fourthPromise;
    releaseFourth();
  });
});
