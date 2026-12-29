import { describe, expect, it } from "bun:test";
import { Elysia } from "elysia";
import { createSignedSessionToken } from "../../common/auth/pdf-session.js";
import { createKnowledgeBaseRoutes } from "./routes.js";

const TEST_SECRET = "test-kb-session-secret-minimum-32-chars!!";

describe("Knowledge Base API routes", () => {
  it("passes buildPageImageUrl to queryKnowledgeBase and serves scoped page images", async () => {
    let capturedUrl = "";
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

    const app = new Elysia({ prefix: "/api" }).use(
      createKnowledgeBaseRoutes({
        sessionSecret: TEST_SECRET,
        query: async (params) => {
          capturedUrl = params.buildPageImageUrl?.("pi-doc-42", 3) ?? "";
          return {
            strategy: "page-search",
            toTextStreamResponse: () => new Response(`![Figure 1](${capturedUrl})`),
          };
        },
        getPageImage: async ({ userId, docId, page }) => {
          if (userId === "user_default" && docId === "pi-doc-42" && page === 3) {
            return { bytes: jpegBytes, mimeType: "image/jpeg" };
          }
          return null;
        },
      }),
    );

    const token = createSignedSessionToken("user_alice", TEST_SECRET);

    // 1. POST /api/knowledge-base/query passes an embeddable page image URL builder
    const queryRes = await app.handle(
      new Request("http://localhost:4000/api/knowledge-base/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: "user_default",
          messages: [{ role: "user", content: "Show Figure 1" }],
        }),
      }),
    );
    expect(queryRes.status).toBe(200);
    expect(capturedUrl).toBe(
      "http://localhost:4000/api/knowledge-base/documents/pi-doc-42/pages/3/image?userId=user_default",
    );
    expect(await queryRes.text()).toBe(`![Figure 1](${capturedUrl})`);

    // 2. GET /api/knowledge-base/documents/:docId/pages/:page/image returns JPEG bytes
    const imgRes = await app.handle(
      new Request(capturedUrl, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(imgRes.status).toBe(200);
    expect(imgRes.headers.get("content-type")).toBe("image/jpeg");
    expect(imgRes.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(imgRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await imgRes.arrayBuffer())).toEqual(jpegBytes);

    // 3. Unknown/unauthorized userId returns 404
    const notFoundRes = await app.handle(
      new Request(
        "http://localhost:4000/api/knowledge-base/documents/pi-doc-42/pages/3/image?userId=other_user",
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );
    expect(notFoundRes.status).toBe(404);

    // 4. Invalid page number rejected by schema (422)
    const invalidPageRes = await app.handle(
      new Request(
        "http://localhost:4000/api/knowledge-base/documents/pi-doc-42/pages/0/image?userId=user_default",
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );
    expect(invalidPageRes.status).toBe(422);

    // 5. Invalid bearer token rejected (401)
    const badAuthRes = await app.handle(
      new Request(capturedUrl, {
        headers: { Authorization: "Bearer invalid.token" },
      }),
    );
    expect(badAuthRes.status).toBe(401);

    // 6. Malformed X-Forwarded-Host falls back cleanly to request origin instead of 500
    const badHostRes = await app.handle(
      new Request("http://localhost:4000/api/knowledge-base/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "X-Forwarded-Host": "bad/host:abc",
        },
        body: JSON.stringify({
          userId: "user_default",
          messages: [{ role: "user", content: "Show Figure 1" }],
        }),
      }),
    );
    expect(badHostRes.status).toBe(200);
    expect(capturedUrl).toBe(
      "http://localhost:4000/api/knowledge-base/documents/pi-doc-42/pages/3/image?userId=user_default",
    );
  });
});
