import { describe, expect, it } from "bun:test";
import type { UIMessage } from "@satyaki/ai";
import { MockLanguageModelV4 } from "@satyaki/ai/test";
import {
  DUMMY_IMAGE_USER_ID,
  MemoryImageChatStore,
  MemoryImageTemplateStore,
} from "@satyaki/db/images";
import { createApp } from "../../app.js";
import { createImagesRoutes } from "./routes.js";
import type { ImageObjectStore } from "./storage.js";

const INITIAL_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03, 0x04,
]);
const EDITED_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x09, 0x08, 0x07, 0x06,
]);

const ZERO_USAGE = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: {
    total: 10,
    text: 10,
    reasoning: undefined,
  },
};

function userMessage(id: string, text: string): UIMessage {
  return { id, role: "user", parts: [{ type: "text", text }] };
}

function createMemoryS3Storage() {
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const storage: ImageObjectStore = {
    async put(key, bytes, contentType) {
      objects.set(key, { bytes: new Uint8Array(bytes), contentType });
      return `https://cdn.example.com/${key}`;
    },
    async get(key) {
      return objects.get(key) ?? null;
    },
    async delete(key) {
      objects.delete(key);
    },
  };
  return { storage, objects };
}

function createToolThenTextModel(params: {
  toolName: "generateImage" | "editImage";
  toolInput: Record<string, unknown>;
  finalText: string;
}) {
  let step = 0;
  return new MockLanguageModelV4({
    doStream: async () => {
      step += 1;
      if (step === 1) {
        return {
          stream: new ReadableStream({
            start(controller) {
              controller.enqueue({
                type: "tool-call",
                toolCallId: `call_${params.toolName}`,
                toolName: params.toolName,
                input: JSON.stringify(params.toolInput),
              });
              controller.enqueue({
                type: "finish",
                finishReason: { unified: "tool-calls", raw: "tool_calls" },
                usage: ZERO_USAGE,
              });
              controller.close();
            },
          }),
        };
      }
      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "text-start", id: "txt-1" });
            controller.enqueue({
              type: "text-delta",
              id: "txt-1",
              delta: params.finalText,
            });
            controller.enqueue({ type: "text-end", id: "txt-1" });
            controller.enqueue({
              type: "finish",
              finishReason: { unified: "stop", raw: "stop" },
              usage: ZERO_USAGE,
            });
            controller.close();
          },
        }),
      };
    },
  });
}

describe("conversational image generator & editor agent (UIMessageStream)", () => {
  it("accepts useChat UIMessage[], stores in S3, and handles follow-up edits in one LLM hop", async () => {
    const { storage, objects } = createMemoryS3Storage();
    const chatStore = new MemoryImageChatStore();
    const fluxCalls: Array<{ prompt: string; hasReferenceImage: boolean }> = [];

    let activeModel = createToolThenTextModel({
      toolName: "generateImage",
      toolInput: { prompt: "a cozy alpine cabin at twilight" },
      finalText: "I generated your cozy alpine cabin at twilight.",
    });

    const app = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        getModel: () => activeModel,
        storage,
        chatStore,
        templateStore: new MemoryImageTemplateStore(),
        runFlux2: async (prompt, options) => {
          fluxCalls.push({
            prompt,
            hasReferenceImage: Boolean(options?.referenceImage),
          });
          return {
            buffer: options?.referenceImage ? EDITED_PNG : INITIAL_PNG,
            contentType: "image/png",
            ext: "png",
          };
        },
      }),
    });

    // Turn 1: Initial generation using standard useChat UIMessage[]
    const genRes = await app.handle(
      new Request("http://localhost/api/images/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "sess-1",
          sessionId: "sess-1",
          trigger: "submit-message",
          aspectRatio: "16:9",
          messages: [userMessage("u-1", "draw a cozy alpine cabin")],
        }),
      }),
    );

    expect(genRes.status).toBe(200);
    expect(genRes.headers.get("x-session-id")).toBe("sess-1");
    const genStreamBody = await genRes.text();
    expect(genStreamBody).toContain("I generated your cozy alpine cabin at twilight.");
    expect(genStreamBody).toContain('"status":"generated"');

    expect(fluxCalls).toEqual([
      {
        prompt: "a cozy alpine cabin at twilight",
        hasReferenceImage: false,
      },
    ]);
    expect(objects.size).toBe(1);

    const sessionAfterGen = await chatStore.getSession(DUMMY_IMAGE_USER_ID, "sess-1");
    expect(sessionAfterGen?.messages).toHaveLength(2);
    const firstKey = sessionAfterGen!.latestImageKey!;

    // Turn 2: Follow-up edit via useChat UIMessage[]
    activeModel = createToolThenTextModel({
      toolName: "editImage",
      toolInput: { editPrompt: "add warm chimney smoke and golden sunrise light" },
      finalText: "I updated the cabin with chimney smoke and golden sunrise light.",
    });

    const editRes = await app.handle(
      new Request("http://localhost/api/images/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "sess-1",
          sessionId: "sess-1",
          trigger: "submit-message",
          messages: [
            userMessage("u-1", "draw a cozy alpine cabin"),
            {
              id: "a-1",
              role: "assistant",
              parts: [
                {
                  type: "text",
                  text: "I generated your cozy alpine cabin at twilight.",
                },
              ],
            },
            userMessage("u-2", "now make it sunrise with chimney smoke"),
          ],
        }),
      }),
    );

    expect(editRes.status).toBe(200);
    const editStreamBody = await editRes.text();
    expect(editStreamBody).toContain(
      "I updated the cabin with chimney smoke and golden sunrise light.",
    );
    expect(editStreamBody).toContain('"status":"edited"');

    expect(fluxCalls[1]).toEqual({
      prompt: "add warm chimney smoke and golden sunrise light",
      hasReferenceImage: true,
    });
    expect(objects.size).toBe(2);

    // Recent creations list & templates endpoint
    const listImagesRes = await app.handle(
      new Request("http://localhost/api/images"),
    );
    expect(listImagesRes.status).toBe(200);
    const imageList = (await listImagesRes.json()) as {
      items: Array<{ id: string; key: string }>;
      total: number;
    };
    expect(imageList.total).toBe(2);

    const templatesRes = await app.handle(
      new Request("http://localhost/api/images/templates"),
    );
    expect(templatesRes.status).toBe(200);

    // Verify persisted MongoDB chat history & delete cleanup
    const detailRes = await app.handle(
      new Request("http://localhost/api/images/chats/sess-1"),
    );
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as {
      latestImageKey: string;
      messages: Array<{ role: string; image?: { action: string; key: string } }>;
    };
    expect(detail.messages).toHaveLength(4);
    expect(detail.messages[1]?.image?.action).toBe("generated");
    expect(detail.messages[1]?.image?.key).toBe(firstKey);
    expect(detail.messages[3]?.image?.action).toBe("edited");
    expect(detail.latestImageKey).toBe(detail.messages[3]!.image!.key);

    const deleteRes = await app.handle(
      new Request("http://localhost/api/images/chats/sess-1", {
        method: "DELETE",
      }),
    );
    expect(deleteRes.status).toBe(200);
    expect(objects.size).toBe(0);
  });

  it("gracefully returns an error tool output when editImage is called before any image exists", async () => {
    const { storage } = createMemoryS3Storage();
    const chatStore = new MemoryImageChatStore();
    let fluxCalled = false;

    const model = createToolThenTextModel({
      toolName: "editImage",
      toolInput: { editPrompt: "make it brighter" },
      finalText: "Please tell me what image you want to generate first.",
    });

    const app = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        getModel: () => model,
        storage,
        chatStore,
        runFlux2: async () => {
          fluxCalled = true;
          return { buffer: INITIAL_PNG, contentType: "image/png", ext: "png" };
        },
      }),
    });

    const res = await app.handle(
      new Request("http://localhost/api/images/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess-empty",
          messages: [userMessage("u-1", "make it brighter")],
        }),
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("No previous image found to edit");
    expect(fluxCalled).toBe(false);
  });

  it("rejects chat requests with empty messages array", async () => {
    const app = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        chatStore: new MemoryImageChatStore(),
      }),
    });

    const res = await app.handle(
      new Request("http://localhost/api/images/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: "sess-invalid", messages: [] }),
      }),
    );

    expect(res.status).toBe(422);
  });

  it("serves image template metadata and JPG assets from the API server", async () => {
    const app = createApp({
      imagesRoutesPlugin: createImagesRoutes({
        chatStore: new MemoryImageChatStore(),
        templateStore: new MemoryImageTemplateStore(),
      }),
    });

    const listRes = await app.handle(
      new Request("http://localhost/api/images/templates"),
    );
    expect(listRes.status).toBe(200);
    const catalog = (await listRes.json()) as {
      items: Array<{ id: string; imageSrc: string }>;
    };
    expect(catalog.items.length).toBeGreaterThan(0);
    for (const item of catalog.items) {
      expect(item.imageSrc).toStartWith("http://localhost/api/images/templates/");
      const assetRes = await app.handle(new Request(item.imageSrc));
      expect(assetRes.status).toBe(200);
      expect(assetRes.headers.get("content-type")).toBe("image/jpeg");
      expect(assetRes.headers.get("x-content-type-options")).toBe("nosniff");
      const bytes = new Uint8Array(await assetRes.arrayBuffer());
      expect(bytes[0]).toBe(0xff);
      expect(bytes[1]).toBe(0xd8);
    }

    const unknownRes = await app.handle(
      new Request("http://localhost/api/images/templates/not-allowed.jpg"),
    );
    expect(unknownRes.status).toBe(404);

    const traversalRes = await app.handle(
      new Request("http://localhost/api/images/templates/..secret.jpg"),
    );
    expect(traversalRes.status).toBe(422);
  });
});
