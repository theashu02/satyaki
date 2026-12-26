import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { FLUX_2_MODEL_ID, runFlux2 } from "./flux.js";

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe("runFlux2", () => {
  const originalFetch = globalThis.fetch;
  const savedAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const savedApiToken = process.env.CLOUDFLARE_API_TOKEN;

  beforeEach(() => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "acct-test";
    process.env.CLOUDFLARE_API_TOKEN = "token-test";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (savedAccountId === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = savedAccountId;
    if (savedApiToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = savedApiToken;
  });

  it("sends multipart/form-data for fresh generation and decodes Cloudflare JSON base64 response", async () => {
    let capturedUrl = "";
    let capturedForm: FormData | null = null;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedForm = init?.body as FormData;
      return Response.json({
        success: true,
        result: { image: PNG_BYTES.toString("base64") },
      });
    }) as unknown as typeof fetch;

    const result = await runFlux2("Misty emerald forest at dawn", {
      aspectRatio: "16:9",
    });

    expect(capturedUrl).toBe(
      `https://api.cloudflare.com/client/v4/accounts/acct-test/ai/run/${FLUX_2_MODEL_ID}`,
    );
    expect(capturedForm).toBeInstanceOf(FormData);
    expect(capturedForm!.get("prompt")).toBe("Misty emerald forest at dawn");
    expect(capturedForm!.get("width")).toBe("1280");
    expect(capturedForm!.get("height")).toBe("720");
    expect(capturedForm!.get("input_image_0")).toBeNull();
    expect(result.contentType).toBe("image/png");
    expect(result.ext).toBe("png");
    expect(result.buffer.equals(PNG_BYTES)).toBe(true);
  });

  it("attaches input_image_0 for follow-up edits and accepts binary image responses", async () => {
    let capturedForm: FormData | null = null;

    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedForm = init?.body as FormData;
      return new Response(PNG_BYTES, {
        status: 200,
        headers: { "Content-Type": "image/png" },
      });
    }) as unknown as typeof fetch;

    const result = await runFlux2("Add glowing lanterns along the path", {
      referenceImage: PNG_BYTES,
      referenceContentType: "image/png",
    });

    const inputImage = capturedForm!.get("input_image_0");
    expect(inputImage).toBeInstanceOf(Blob);
    expect((inputImage as Blob).size).toBe(PNG_BYTES.byteLength);
    expect(result.contentType).toBe("image/png");
    expect(result.buffer.equals(PNG_BYTES)).toBe(true);
  });

  it("retries once on transient 503 responses", async () => {
    let attempts = 0;

    globalThis.fetch = (async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response("upstream unavailable", { status: 503 });
      }
      return Response.json({
        success: true,
        result: { image: PNG_BYTES.toString("base64") },
      });
    }) as unknown as typeof fetch;

    const result = await runFlux2("Minimalist ceramic vase");
    expect(attempts).toBe(2);
    expect(result.contentType).toBe("image/png");
  });
});
