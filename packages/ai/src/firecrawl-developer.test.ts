import { describe, expect, it } from "bun:test";
import {
  executeFirecrawlDeveloperSearch,
  extractDeveloperQuery,
  FirecrawlDeveloperSearchProvider,
  formatFirecrawlDeveloperPromptContext,
  hasDeveloperMention,
  type FirecrawlDeveloperProvider,
} from "./index.js";

const DEVELOPER_RESPONSE = {
  success: true,
  data: {
    indexes: {
      developer: {
        results: [
          {
            id: "doc:https://docs.example.dev/start",
            url: "https://docs.example.dev/start",
            title: "Getting started",
            passages: [
              {
                text: "Install the package with bun add example.",
                citation_url: "https://docs.example.dev/start#install",
                truncated: false,
                full_tokens_est: 9,
              },
            ],
            license: { spdx_id: "MIT" },
          },
        ],
        requestId: "developer-request-1",
        latencyMs: 120,
      },
    },
  },
  creditsUsed: 1,
};

describe("Firecrawl developer search service", () => {
  it("detects and cleans @Developer queries", () => {
    expect(hasDeveloperMention("Use @Developer Bun filesystem docs")).toBe(
      true,
    );
    expect(hasDeveloperMention("Explain developer tooling")).toBe(false);
    expect(
      extractDeveloperQuery("@Developer: Bun filesystem docs"),
    ).toBe("Bun filesystem docs");
  });

  it("posts to the developer endpoint and normalizes indexed passages", async () => {
    let requestedUrl = "";
    let requestedInit: RequestInit | undefined;
    const provider = new FirecrawlDeveloperSearchProvider({
      apiKey: "test-key",
      fetch: async (input, init) => {
        requestedUrl = String(input);
        requestedInit = init;
        return Response.json(DEVELOPER_RESPONSE);
      },
    });

    const result = await provider.searchDeveloper({ query: "bun docs" });

    expect(requestedUrl).toBe(
      "https://api.firecrawl.dev/v2/search/developer",
    );
    expect(requestedInit?.method).toBe("POST");
    expect(JSON.parse(String(requestedInit?.body))).toEqual({ query: "bun docs" });
    expect(result.items[0]).toMatchObject({
      kind: "doc",
      url: "https://docs.example.dev/start",
      license: "MIT",
      passages: [
        {
          text: "Install the package with bun add example.",
          citationUrl: "https://docs.example.dev/start#install",
          fullTokensEst: 9,
        },
      ],
    });
    expect(result.requestId).toBe("developer-request-1");
  });

  it("deduplicates results and bounds the passages returned to callers", async () => {
    const repeated = {
      id: "doc:https://docs.example.dev/start",
      url: "https://docs.example.dev/start",
      title: "Getting started",
      passages: [{ text: "Install the package." }],
    };
    const provider: FirecrawlDeveloperProvider = {
      id: "firecrawl-developer",
      available: () => true,
      async searchDeveloper() {
        return {
          items: [
            { ...repeated, kind: "doc" },
            { ...repeated, kind: "doc" },
          ],
        };
      },
    };

    const result = await executeFirecrawlDeveloperSearch({
      query: "@Developer package install",
      provider,
      maxTotalChars: 8,
    });

    expect(result.query).toBe("package install");
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.passages[0]?.text.length).toBeLessThanOrEqual(8);
    expect(result.resultData.sources).toHaveLength(1);
    expect(result.resultData.truncated).toBe(true);
  });

  it("finds later unique results and bounds provider metadata", async () => {
    const provider = new FirecrawlDeveloperSearchProvider({
      apiKey: "test-key",
      fetch: async () => Response.json({
        success: true,
        data: { indexes: { developer: { results: [
          { url: "https://docs.example.dev/a", title: "First" },
          { url: "https://docs.example.dev/a", title: "Duplicate" },
          { url: "javascript:alert(1)", title: "Invalid" },
          {
            url: "https://docs.example.dev/b",
            title: "T".repeat(1_000),
            license: "L".repeat(1_000),
          },
        ] } } },
      }),
    });

    const result = await provider.searchDeveloper({ query: "docs", k: 2 });
    expect(result.items.map((item) => item.url)).toEqual([
      "https://docs.example.dev/a",
      "https://docs.example.dev/b",
    ]);
    expect(result.items[1]?.title.length).toBe(240);
    expect(result.items[1]?.license?.length).toBe(80);
    expect(result.truncated).toBeUndefined();
  });

  it("forwards k on the wire when specified and avoids false truncated flags on duplicate-only overflow", async () => {
    let body: unknown;
    const provider = new FirecrawlDeveloperSearchProvider({
      apiKey: "test-key",
      fetch: async (_input, init) => {
        body = JSON.parse(String(init?.body));
        return Response.json({
          success: true,
          results: [
            { url: "https://docs.example.dev/a", title: "A" },
            { url: "https://docs.example.dev/a", title: "A duplicate" },
          ],
        });
      },
    });

    const outcome = await executeFirecrawlDeveloperSearch({
      query: "@Developer docs",
      provider,
      k: 1,
    });
    expect(body).toEqual({ query: "docs", k: 1 });
    expect(outcome.items).toHaveLength(1);
    expect(outcome.resultData.truncated).toBe(false);
  });

  it("rejects oversized responses before parsing", async () => {
    const provider = new FirecrawlDeveloperSearchProvider({
      apiKey: "test-key",
      fetch: async () => new Response("x".repeat(2 * 1024 * 1024 + 1)),
    });

    await expect(provider.searchDeveloper({ query: "docs" })).rejects.toThrow(
      "response exceeded the size limit",
    );
  });

  it("bounds the assembled model context", async () => {
    const provider: FirecrawlDeveloperProvider = {
      id: "firecrawl-developer",
      available: () => true,
      async searchDeveloper() {
        return {
          items: Array.from({ length: 20 }, (_, index) => ({
            id: `doc:${index}`,
            kind: "doc" as const,
            url: `https://docs.example.dev/${"guide".repeat(180)}${index}`,
            title: "T".repeat(240),
            passages: [{ text: "Example code. ".repeat(200) }],
          })),
        };
      },
    };
    const result = await executeFirecrawlDeveloperSearch({
      query: "@Developer docs",
      provider,
      k: 20,
    });
    const context = formatFirecrawlDeveloperPromptContext(result);

    expect(context.length).toBeLessThanOrEqual(24_000);
    expect(
      context.endsWith("never invent APIs, flags, or URLs not supported by the context."),
    ).toBe(true);
  });
});
