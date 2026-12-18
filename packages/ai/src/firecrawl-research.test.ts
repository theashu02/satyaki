import { describe, expect, it } from "bun:test";
import {
  buildFirecrawlResearchPapersUrl,
  executeFirecrawlResearchPaperSearch,
  extractResearchPaperQuery,
  FIRECRAWL_RESEARCH_PROVIDER_ID,
  type FirecrawlResearchPaperProvider,
  FirecrawlResearchPapersProvider,
  formatFirecrawlResearchPromptContext,
  hasResearchPaperMention,
  resolveConfiguredFirecrawlResearchProvider,
  resolveResearchPaperUrl,
  stripResearchPaperMentions,
  WebSearchError,
} from "./index.js";

const SAMPLE_FIRECRAWL_RESEARCH_RESPONSE = {
  success: true,
  data: {
    indexes: {
      research: {
        results: [
          {
            paperId: "199451131439767123",
            primaryId: "arxiv:2505.01658",
            ids: {
              arxiv: ["2505.01658"],
            },
            title:
              "A Survey on Inference Engines for Large Language Models: Perspectives on Optimization and Efficiency",
            abstract:
              "Large language models (LLMs) are widely applied in chatbots, code generators, and search engines.",
            fullTextLicensed: true,
            authors: [
              "Sihyeong Park",
              "Sungryeol Jeon",
              "Chaelyn Lee",
              "Seokhun Jeon",
              "Byung-Soo Kim",
              "Jemin Lee",
            ],
            createdDate: "2025-05-03",
            updateDate: "2025-11-27",
            score: 0.9915664956462736,
          },
          {
            paperId: "8766921709131227451",
            primaryId: "pmid:41237023",
            ids: {
              doi: ["10.1109/TNNLS.2025.3628671"],
              pmid: ["41237023"],
            },
            title:
              "Survey on Efficient Large Language Models: Principles, Algorithms, Applications, and Open Issues.",
            abstract:
              "To address these issues, a wide range of inference optimization techniques have been proposed.",
            fullTextLicensed: false,
            authors: ["Jian Cheng", "Haidong Kang", "Yuxin Shao"],
            createdDate: "2026-05-01",
            updateDate: "2026-05-04",
            score: 0.9829186134861453,
          },
        ],
        requestId: "01a28a9f-deab-7363-96d8-68a5b0f25978",
        latencyMs: 2955,
      },
    },
  },
  creditsUsed: 0,
};

describe("Firecrawl Research Paper search service", () => {
  it("detects @Research Paper mentions, extracts clean queries, and resolves arXiv/PMID/DOI URLs", () => {
    expect(
      hasResearchPaperMention(
        "@Research Paper llm inference engine optimization",
      ),
    ).toBe(true);
    expect(
      hasResearchPaperMention("Compare @research papers on FlashInfer"),
    ).toBe(true);
    expect(hasResearchPaperMention("Explain research papers")).toBe(false);

    expect(
      extractResearchPaperQuery(
        "@Research Paper llm inference engine optimization",
      ),
    ).toBe("llm inference engine optimization");
    expect(
      extractResearchPaperQuery(
        "@Research-Paper: speculative decoding latency",
      ),
    ).toBe("speculative decoding latency");
    expect(
      stripResearchPaperMentions(
        "Compare @Research Paper, then explain the result",
      ),
    ).toBe("Compare, then explain the result");
    expect(
      extractResearchPaperQuery("@ResearchPaper FlashInfer KV cache"),
    ).toBe("FlashInfer KV cache");

    expect(
      resolveResearchPaperUrl({
        primaryId: "arxiv:2505.01658",
        ids: { arxiv: ["2505.01658"] },
      }),
    ).toBe("https://arxiv.org/abs/2505.01658");

    expect(
      resolveResearchPaperUrl({
        primaryId: "pmid:41237023",
        ids: { doi: ["10.1109/TNNLS.2025.3628671"], pmid: ["41237023"] },
      }),
    ).toBe("https://pubmed.ncbi.nlm.nih.gov/41237023/");

    expect(
      resolveResearchPaperUrl({
        primaryId: "doi:10.1109/TNNLS.2025.3628671",
      }),
    ).toBe("https://doi.org/10.1109/TNNLS.2025.3628671");

    expect(
      buildFirecrawlResearchPapersUrl({
        baseUrl: "https://api.firecrawl.dev",
        query: "llm inference engine optimization",
        k: 10,
      }),
    ).toBe(
      "https://api.firecrawl.dev/v2/search/research/papers?query=llm+inference+engine+optimization&k=10",
    );
  });

  it("calls /v2/search/research/papers with Bearer auth, parses papers, bounds context, and formats LLM prompt", async () => {
    let capturedUrl = "";
    let capturedAuth = "";

    const provider = new FirecrawlResearchPapersProvider({
      apiKey: "fc-secret-research-123",
      fetch: async (input, init) => {
        capturedUrl = String(input);
        const headers = new Headers(init?.headers);
        capturedAuth = headers.get("Authorization") ?? "";
        return new Response(
          JSON.stringify(SAMPLE_FIRECRAWL_RESEARCH_RESPONSE),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      },
    });

    const outcome = await executeFirecrawlResearchPaperSearch({
      query: "@Research Paper llm inference engine optimization",
      provider,
      k: 10,
    });

    expect(capturedUrl).toBe(
      "https://api.firecrawl.dev/v2/search/research/papers?query=llm+inference+engine+optimization&k=10",
    );
    expect(capturedAuth).toBe("Bearer fc-secret-research-123");
    expect(outcome.requestId).toBe("01a28a9f-deab-7363-96d8-68a5b0f25978");
    expect(outcome.latencyMs).toBe(2955);
    expect(outcome.papers).toHaveLength(2);
    expect(outcome.papers[0]?.url).toBe("https://arxiv.org/abs/2505.01658");
    expect(outcome.papers[1]?.url).toBe(
      "https://pubmed.ncbi.nlm.nih.gov/41237023/",
    );
    expect(outcome.resultData.provider).toBe(FIRECRAWL_RESEARCH_PROVIDER_ID);
    expect(outcome.resultData.sources).toHaveLength(2);
    expect(outcome.resultData.papers).toHaveLength(2);

    const context = formatFirecrawlResearchPromptContext(outcome);
    expect(context).toContain("A Survey on Inference Engines");
    expect(context).toContain("arxiv:2505.01658");
    expect(context).toContain("Sihyeong Park");
    expect(context).toContain("https://arxiv.org/abs/2505.01658");

    const directEndpointProvider = new FirecrawlResearchPapersProvider({
      apiKey: "fc-direct-key",
      fetch: async () =>
        new Response(
          JSON.stringify({
            success: true,
            partial: true,
            results:
              SAMPLE_FIRECRAWL_RESEARCH_RESPONSE.data.indexes.research.results,
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        ),
    });

    const directOutcome = await executeFirecrawlResearchPaperSearch({
      query: "llm inference engine optimization",
      provider: directEndpointProvider,
      k: 10,
    });
    expect(directOutcome.papers).toHaveLength(2);
    expect(directOutcome.papers[0]?.primaryId).toBe("arxiv:2505.01658");
    expect(directOutcome.resultData.papers).toHaveLength(2);
    expect(directOutcome.resultData.partial).toBe(true);
    expect(formatFirecrawlResearchPromptContext(directOutcome)).toContain(
      "partial result set",
    );
  });

  it("redacts API keys on HTTP errors and aborts cleanly without leaking timers", async () => {
    const failingProvider = new FirecrawlResearchPapersProvider({
      apiKey: "fc-secret-998877",
      fetch: async () =>
        new Response("Invalid key fc-secret-998877", { status: 401 }),
    });

    await expect(
      executeFirecrawlResearchPaperSearch({
        query: "speculative decoding",
        provider: failingProvider,
      }),
    ).rejects.toThrow("[redacted]");

    const controller = new AbortController();
    const slowProvider = new FirecrawlResearchPapersProvider({
      apiKey: "fc-test",
      fetch: async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        }),
    });

    queueMicrotask(() => controller.abort());
    await expect(
      executeFirecrawlResearchPaperSearch({
        query: "paged attention",
        provider: slowProvider,
        signal: controller.signal,
      }),
    ).rejects.toThrow(WebSearchError);

    expect(resolveConfiguredFirecrawlResearchProvider({}).available()).toBe(
      false,
    );
  });

  it("keeps the total abstract budget bounded and carries partial results", async () => {
    const provider: FirecrawlResearchPaperProvider = {
      id: FIRECRAWL_RESEARCH_PROVIDER_ID,
      available: () => true,
      async searchPapers() {
        return {
          partial: true,
          papers: Array.from({ length: 3 }, (_, index) => ({
            paperId: `paper-${index}`,
            primaryId: `doi:10.1000/${index}`,
            title: `Paper ${index}`,
            abstract: "a".repeat(300),
            authors: [],
            url: `https://doi.org/10.1000/${index}`,
          })),
        };
      },
    };

    const result = await executeFirecrawlResearchPaperSearch({
      query: "@Research Paper bounded context",
      provider,
      k: 3,
      maxAbstractChars: 300,
      maxTotalChars: 500,
    });

    const abstractChars = result.papers.reduce(
      (total, paper) => total + (paper.abstract?.length ?? 0),
      0,
    );
    expect(abstractChars).toBeLessThanOrEqual(500);
    expect(result.resultData.partial).toBe(true);
  });
});
