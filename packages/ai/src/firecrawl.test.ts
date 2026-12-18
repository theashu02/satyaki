import { describe, expect, it } from "bun:test";
import {
  FirecrawlWebScrapeProvider,
  WebSearchError,
  executeFirecrawlScrape,
  extractScrapeUrlsFromPrompt,
  formatFirecrawlPromptContext,
  isUnsafeScrapeHost,
  resolveConfiguredFirecrawlProvider,
  resolveFirecrawlConfig,
  type FirecrawlClientLike,
  type FirecrawlDocumentLike,
  type FirecrawlScrapeCallOptions,
} from "./index.js";

describe("Firecrawl website scraping service", () => {
  it("extracts valid public http(s) URLs, cleans punctuation, deduplicates, and blocks SSRF targets", () => {
    const prompt =
      "Check (https://firecrawl.dev/pricing), https://en.wikipedia.org/wiki/C_(programming_language). Also skip https://firecrawl.dev/pricing and http://localhost:3000 and http://169.254.169.254/latest/meta-data/ and http://user:pass@example.com and https://docs.example.com/guide?tab=api!";

    expect(extractScrapeUrlsFromPrompt(prompt, 5)).toEqual([
      "https://firecrawl.dev/pricing",
      "https://en.wikipedia.org/wiki/C_(programming_language)",
      "https://docs.example.com/guide?tab=api",
    ]);

    expect(extractScrapeUrlsFromPrompt(prompt, 2)).toHaveLength(2);
    expect(isUnsafeScrapeHost("localhost")).toBe(true);
    expect(isUnsafeScrapeHost("127.0.0.1")).toBe(true);
    expect(isUnsafeScrapeHost("10.0.0.5")).toBe(true);
    expect(isUnsafeScrapeHost("192.168.1.1")).toBe(true);
    expect(isUnsafeScrapeHost("[::1]")).toBe(true);
    expect(isUnsafeScrapeHost("[fe90::1]")).toBe(true);
    expect(isUnsafeScrapeHost("[fd12::1]")).toBe(true);
    expect(isUnsafeScrapeHost("metadata.google.internal")).toBe(true);
    expect(isUnsafeScrapeHost("firecrawl.dev")).toBe(false);
  });

  it("keeps balanced URL parentheses while trimming interleaved trailing punctuation", () => {
    const url = "https://example.com/a_(b)";
    expect(extractScrapeUrlsFromPrompt(url + ".)".repeat(1600))).toEqual([url]);
  });

  it("scrapes with markdown + html formats, strips html fallback, and redacts API keys on error", async () => {
    const calls: Array<{ url: string; options?: FirecrawlScrapeCallOptions }> = [];
    const mockClient: FirecrawlClientLike = {
      async scrape(url, options): Promise<FirecrawlDocumentLike> {
        calls.push({ url, options });
        if (url.includes("html-only")) {
          return {
            html: "<script>alert(1)</script><main><h1>Hello</h1><p>HTML body</p></main>",
            metadata: { ogTitle: "HTML Fallback", sourceURL: url },
          };
        }
        return {
          markdown: "# Firecrawl\n\nTurn websites into LLM-ready markdown.",
          html: "<h1>Firecrawl</h1>",
          metadata: {
            title: "Firecrawl Docs",
            description: "Turn websites into LLM-ready data.",
            publishedTime: "2026-12-01",
            sourceURL: "https://firecrawl.dev/",
          },
        };
      },
    };

    const provider = new FirecrawlWebScrapeProvider({
      apiKey: "fc-secret-key-999999",
      maxAgeMs: 120_000,
      timeoutMs: 15_000,
      client: mockClient,
    });

    const first = await provider.scrape("https://firecrawl.dev");
    expect(calls[0]).toEqual({
      url: "https://firecrawl.dev",
      options: {
        formats: ["markdown", "html"],
        onlyMainContent: true,
        maxAge: 120_000,
        timeout: 15_000,
      },
    });
    expect(first).toEqual({
      url: "https://firecrawl.dev/",
      title: "Firecrawl Docs",
      description: "Turn websites into LLM-ready data.",
      markdown: "# Firecrawl\n\nTurn websites into LLM-ready markdown.",
      publishedAt: "2026-12-01",
    });

    const fallback = await provider.scrape("https://example.com/html-only");
    expect(fallback.title).toBe("HTML Fallback");
    expect(fallback.markdown).toBe("Hello HTML body");

    const failingProvider = new FirecrawlWebScrapeProvider({
      apiKey: "fc-secret-key-999999",
      client: {
        async scrape() {
          throw new Error("Unauthorized token fc-secret-key-999999");
        },
      },
    });
    await expect(failingProvider.scrape("https://firecrawl.dev")).rejects.toThrow(
      "[redacted]",
    );
  });

  it("executes multi-URL scrapes concurrently, caps markdown budgets, keeps partial wins, and formats prompt context", async () => {
    const provider = new FirecrawlWebScrapeProvider({
      apiKey: "fc-test",
      client: {
        async scrape(url) {
          if (url.includes("broken")) {
            throw new Error("502 Bad Gateway");
          }
          return {
            markdown: "A".repeat(80),
            metadata: { title: `Title for ${url}`, sourceURL: url },
          };
        },
      },
    });

    const result = await executeFirecrawlScrape({
      urls: [
        "https://a.example.com",
        "https://broken.example.com",
        "https://b.example.com",
      ],
      provider,
      maxCharsPerPage: 50,
      maxCharsTotal: 75,
    });

    expect(result.pages).toHaveLength(2);
    expect(result.errors).toHaveLength(1);
    expect(result.pages[0]!.markdown.length).toBeLessThanOrEqual(50);
    expect(result.pages.reduce((size, page) => size + page.markdown.length, 0)).toBeLessThanOrEqual(75);
    expect(result.resultData.provider).toBe("firecrawl");
    expect(result.resultData.sources).toHaveLength(2);

    const context = formatFirecrawlPromptContext(result);
    expect(context).toContain("External web excerpts below");
    expect(context).toContain("https://a.example.com");
    expect(context).toContain("Failed scrapes:");
    expect(context).toContain("https://broken.example.com");
  });

  it("aborts immediately when signal aborts and resolves env configuration", async () => {
    const controller = new AbortController();
    const slowProvider = new FirecrawlWebScrapeProvider({
      apiKey: "fc-test",
      client: {
        async scrape() {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          return { markdown: "late" };
        },
      },
    });

    queueMicrotask(() => controller.abort());
    await expect(
      executeFirecrawlScrape({
        urls: ["https://firecrawl.dev"],
        provider: slowProvider,
        signal: controller.signal,
      }),
    ).rejects.toThrow(WebSearchError);

    expect(resolveConfiguredFirecrawlProvider({}).available()).toBe(false);
    const cfg = resolveFirecrawlConfig({
      FIRECRAWL_API_KEY: " fc-123 ",
      FIRECRAWL_BASE_URL: "https://api.firecrawl.dev",
      FIRECRAWL_MAX_AGE_MS: "0",
      FIRECRAWL_TIMEOUT_MS: "20000",
    });
    expect(cfg.apiKey).toBe("fc-123");
    expect(cfg.maxAgeMs).toBe(0);
    expect(cfg.timeoutMs).toBe(20_000);
  });
});
