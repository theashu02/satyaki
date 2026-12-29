import { beforeEach, describe, expect, it } from "bun:test";
import type { DocumentItem, PageIndexClient, PageSearchClient } from "@pageindex/sdk";
import { retrieveKnowledgeBaseContext, queryKnowledgeBase } from "./retrieval.js";
import {
  buildPageSearchQueries,
  clearPageSearchCache,
  detectImageMimeType,
  formatRetrievedPagesPrompt,
  isCatalogListingQuery,
  runScopedPageSearch,
} from "./search.js";
import { createPageIndexTools } from "./tools.js";
import { getUserFolderName, resetCachedUserFolderId } from "./user-scope.js";

function makeDoc(overrides: Partial<DocumentItem> & { id: string; name: string }): DocumentItem {
  return {
    description: null,
    status: "completed",
    createdAt: "2026-12-27T00:00:00.000Z",
    pageNum: 10,
    ...overrides,
  };
}

describe("@satyaki/knowledge-base hybrid vectorless RAG retrieval", () => {
  beforeEach(() => {
    clearPageSearchCache();
  });

  it("detects catalog listing queries without spending Page Search credits", () => {
    expect(isCatalogListingQuery([{ role: "user", content: "List my documents" }])).toBe(true);
    expect(
      isCatalogListingQuery([{ role: "user", content: "What files are in my knowledge base?" }]),
    ).toBe(true);
    expect(
      isCatalogListingQuery([
        { role: "user", content: "What was Q4 revenue in the annual report?" },
      ]),
    ).toBe(false);
  });

  it("detects image mime types from magic bytes", () => {
    expect(detectImageMimeType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe(
      "image/png",
    );
    expect(detectImageMimeType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(
      detectImageMimeType(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe("image/webp");
  });

  it("enriches short referential follow-up questions with prior turn context", () => {
    const single = buildPageSearchQueries([
      { role: "user", content: "What methodology does PIER-QA use?" },
    ]);
    expect(single).toEqual(["What methodology does PIER-QA use?"]);

    const followUp = buildPageSearchQueries([
      { role: "user", content: "Tell me about the PIER-QA paper." },
      { role: "assistant", content: "PIER-QA is a multimodal PDF RAG system." },
      { role: "user", content: "What datasets did they evaluate it on?" },
    ]);
    expect(followUp).toHaveLength(1);
    expect(followUp[0]).toContain("PIER-QA paper");
    expect(followUp[0]).toContain("What datasets did they evaluate it on?");
  });

  it("uses docId fast-path for 1 document and folderId recursive search for multiple documents, with caching", async () => {
    const searchCalls: Array<{ questions: string[]; options: Record<string, unknown> }> = [];
    const fakeSearchClient = {
      search: async (questions: string[], options: Record<string, unknown>) => {
        searchCalls.push({ questions, options });
        return {
          id: "srch_1",
          results: [
            {
              question: questions[0]!,
              documents: [
                {
                  id: "doc_a",
                  name: "report.pdf",
                  pageNum: 12,
                  folderId: "fld_u1",
                  collectionId: null,
                  metadata: null,
                  relevance: 0.95,
                  pages: [
                    { page: 4, relevance: 1.0, read: "text" as const, text: "Revenue was $4.2B." },
                    { page: 5, relevance: 0.8, read: "image" as const, text: "Chart caption" },
                  ],
                  failed_pages: [],
                },
              ],
            },
          ],
          failed_documents: [],
          processing_documents: [],
          usage: {
            documents: 2,
            billable_documents: 2,
            pages: 12,
            billable_pages: 12,
            questions: 1,
            credits: 0.12,
            balance: 100,
          },
          seconds: 0.8,
        };
      },
    } as unknown as PageSearchClient;

    const fetchedImagePages: number[] = [];
    const fakeClient = {
      api: {
        pageImage: async (_docId: string, page: number) => {
          fetchedImagePages.push(page);
          return new Uint8Array([0xff, 0xd8, 0xff]);
        },
      },
    } as unknown as PageIndexClient;

    // Single doc -> searches directly by docId (skips document-ranking step)
    const oneDoc = [makeDoc({ id: "doc_a", name: "report.pdf" })];
    const r1 = await runScopedPageSearch({
      folderId: "fld_u1",
      completedDocs: oneDoc,
      queries: ["What was revenue?"],
      client: fakeClient,
      searchClient: fakeSearchClient,
      enableVision: true,
    });
    expect(searchCalls[0]?.options).toMatchObject({ docId: "doc_a", includeText: true });
    expect(r1.fromCache).toBe(false);
    expect(r1.pages).toHaveLength(2);
    // Top relevant pages get renders, not only image-flagged ones.
    expect(fetchedImagePages).toEqual([4, 5]);
    expect(r1.images).toHaveLength(2);
    // Fake pageImage bytes start with 0xff 0xd8 0xff -> JPEG.
    expect(r1.images.every((img) => img.mimeType === "image/jpeg")).toBe(true);

    // Repeat query hits cache (no second API call)
    const r1Cached = await runScopedPageSearch({
      folderId: "fld_u1",
      completedDocs: oneDoc,
      queries: ["What was revenue?"],
      client: fakeClient,
      searchClient: fakeSearchClient,
      enableVision: true,
    });
    expect(r1Cached.fromCache).toBe(true);
    expect(searchCalls).toHaveLength(1);

    // Different topKPages bypasses cache instead of returning stale subset
    await runScopedPageSearch({
      folderId: "fld_u1",
      completedDocs: oneDoc,
      queries: ["What was revenue?"],
      client: fakeClient,
      searchClient: fakeSearchClient,
      enableVision: true,
      topKPages: 10,
    });
    expect(searchCalls).toHaveLength(2);

    // Multiple docs -> searches folderId with recursive: true
    const twoDocs = [
      makeDoc({ id: "doc_a", name: "report.pdf" }),
      makeDoc({ id: "doc_b", name: "manual.pdf", pageNum: 200 }),
    ];
    await runScopedPageSearch({
      folderId: "fld_u1",
      completedDocs: twoDocs,
      queries: ["What was revenue?"],
      client: fakeClient,
      searchClient: fakeSearchClient,
    });
    expect(searchCalls[2]?.options).toMatchObject({
      folderId: "fld_u1",
      recursive: true,
      maxDocuments: 2,
      includeText: true,
    });

    const formatted = formatRetrievedPagesPrompt(
      r1.pages,
      (docId, page) =>
        `http://localhost:4000/api/knowledge-base/documents/${docId}/pages/${page}/image?userId=u1`,
    );
    expect(formatted).toContain("[report.pdf, p. 4]");
    expect(formatted).toContain("Revenue was $4.2B.");
    expect(formatted).toContain(
      "Page image URL: http://localhost:4000/api/knowledge-base/documents/doc_a/pages/4/image?userId=u1",
    );
  });

  it("normalizes MCP paths, attaches page image URLs, and maps viewPages pictures via AI SDK v7 toModelOutput", async () => {
    const requestedPaths: string[] = [];
    let searchDocsArgs: Record<string, unknown> | undefined;
    const fakeClient = {
      tools: {
        getPageContent: async (params: { path: string; pages: string }) => {
          requestedPaths.push(params.path);
          return {
            doc_name: "paper.pdf",
            path: params.path,
            total_pages: 14,
            requested_pages: params.pages,
            returned_pages: params.pages,
            content: [{ page: 3, text: "Figure 1 architecture overview." }],
            picture_pages: "3",
            pictures: [{ page: 3, data: "RAW_BASE64_SHOULD_BE_STRIPPED", mimeType: "image/jpeg" }],
            next_steps: {},
          };
        },
        viewPages: async (params: { path: string; pages: string }) => {
          requestedPaths.push(params.path);
          return {
            doc_name: "paper.pdf",
            path: params.path,
            total_pages: 14,
            requested_pages: params.pages,
            returned_pages: params.pages,
            content: [{ page: 3, text: "Figure 1 architecture overview." }],
            pictures: [{ page: 3, data: "/9j/4AAQ", mimeType: "image/jpeg" }],
            next_steps: {},
          };
        },
        searchDocuments: async (params: Record<string, unknown>) => {
          searchDocsArgs = params;
          return { results: [], next_steps: { summary: "", options: [] } };
        },
      },
    } as unknown as PageIndexClient;

    const tools = createPageIndexTools("fld_tools_test", {
      client: fakeClient,
      enableVision: true,
      mode: "full",
      defaultFolderPrefix: "kb-user-alice",
      docIdByPath: new Map([
        ["paper.pdf", "pi-paper-1"],
        ["kb-user-alice/paper.pdf", "pi-paper-1"],
      ]),
      buildPageImageUrl: (docId, page) =>
        `http://localhost:4000/api/knowledge-base/documents/${docId}/pages/${page}/image?userId=alice`,
    });

    const getPage = tools.pageindex_get_page_content!;
    const pageResult = (await getPage.execute!({ path: "paper.pdf", pages: "3" } as never, {
      toolCallId: "tc-1",
      messages: [],
      context: {},
    })) as {
      content: Array<{ page: number; text: string; image_url?: string }>;
      pictures?: unknown;
    };

    expect(requestedPaths[0]).toBe("kb-user-alice/paper.pdf");
    expect(pageResult.pictures).toBeUndefined();
    expect(pageResult.content[0]?.image_url).toBe(
      "http://localhost:4000/api/knowledge-base/documents/pi-paper-1/pages/3/image?userId=alice",
    );

    // Subfolder paths within the user folder also get scoped properly
    await getPage.execute!({ path: "2024/paper.pdf", pages: "3" } as never, {
      toolCallId: "tc-1b",
      messages: [],
      context: {},
    });
    expect(requestedPaths[1]).toBe("kb-user-alice/2024/paper.pdf");

    // Full-mode searchDocuments forwards topK (not deprecated keyword limit)
    await tools.pageindex_search_documents!.execute!(
      { questions: ["architecture"], topK: 5 } as never,
      { toolCallId: "tc-1c", messages: [], context: {} },
    );
    expect(searchDocsArgs).toEqual({ questions: ["architecture"], topK: 5 });

    const viewPages = tools.pageindex_view_pages!;
    const viewResult = await viewPages.execute!({ path: "paper.pdf", pages: "3" } as never, {
      toolCallId: "tc-2",
      messages: [],
      context: {},
    });
    expect(requestedPaths[2]).toBe("kb-user-alice/paper.pdf");

    const modelOutput = await viewPages.toModelOutput!({
      toolCallId: "tc-2",
      input: { path: "paper.pdf", pages: "3" },
      output: viewResult,
    });
    expect(modelOutput.type).toBe("content");
    if (modelOutput.type === "content") {
      expect(modelOutput.value).toHaveLength(2);
      expect(modelOutput.value[0]).toMatchObject({ type: "text" });
      if (modelOutput.value[0]?.type === "text") {
        expect(modelOutput.value[0].text).toContain("pi-paper-1/pages/3/image");
        expect(modelOutput.value[0].text).not.toContain("/9j/4AAQ");
      }
      expect(modelOutput.value[1]).toEqual({
        type: "file",
        mediaType: "image/jpeg",
        data: { type: "data", data: "/9j/4AAQ" },
        filename: "paper.pdf — page 3",
      });
    }
  });

  it("gracefully falls back to outline-agent and preloads >3 short outlines within character budget", async () => {
    const userId = "user_fallback_test";
    await resetCachedUserFolderId(userId);

    const docs = [1, 2, 3, 4, 5].map((n) =>
      makeDoc({ id: `doc_fb_${n}`, name: `notes_${n}.pdf`, pageNum: 8 }),
    );

    const fakeClient = {
      api: {
        listFolders: async () => ({
          folders: [{ id: "fld_fb", name: getUserFolderName(userId) }],
          total: 1,
        }),
        listDocuments: async () => ({
          documents: docs,
          total: docs.length,
          limit: 50,
          offset: 0,
        }),
        getOutline: async (docId: string) => ({
          doc_id: docId,
          status: "completed",
          index_status: "completed",
          result: { pages: 8, outline: `p.1 Summary (${docId})\np.2 Architecture` },
        }),
      },
    } as unknown as PageIndexClient;

    const failingSearch = {
      search: async () => {
        throw new Error("402 USAGE_LIMIT_REACHED");
      },
    } as unknown as PageSearchClient;

    const ctx = await retrieveKnowledgeBaseContext({
      userId,
      messages: [{ role: "user", content: "Explain the architecture" }],
      client: fakeClient,
      searchClient: failingSearch,
    });

    expect(ctx.strategy).toBe("outline-agent");
    expect(ctx.preloadedOutlinesPrompt).toContain("p.1 Summary (doc_fb_1)");
    expect(ctx.preloadedOutlinesPrompt).toContain("p.1 Summary (doc_fb_5)");
    expect(ctx.allOutlinesComplete).toBe(true);
  });

  it("answers catalog queries directly without invoking LLM or Page Search", async () => {
    const userId = "user_catalog_test";
    await resetCachedUserFolderId(userId);
    let searchCalled = false;

    const fakeClient = {
      api: {
        listFolders: async () => ({
          folders: [{ id: "fld_cat", name: getUserFolderName(userId) }],
          total: 1,
        }),
        listDocuments: async () => ({
          documents: [
            makeDoc({ id: "doc_1", name: "alpha.pdf", pageNum: 12 }),
            makeDoc({ id: "doc_2", name: "beta.pdf", status: "processing", pageNum: 4 }),
          ],
          total: 2,
          limit: 50,
          offset: 0,
        }),
      },
    } as unknown as PageIndexClient;

    const fakeSearch = {
      search: async () => {
        searchCalled = true;
        throw new Error("should not be called");
      },
    } as unknown as PageSearchClient;

    const res = await queryKnowledgeBase({
      userId,
      messages: [{ role: "user", content: "List my documents" }],
      client: fakeClient,
      searchClient: fakeSearch,
    });

    expect(res.strategy).toBe("catalog");
    expect(searchCalled).toBe(false);
    const text = await res.toTextStreamResponse().text();
    expect(text).toContain("alpha.pdf");
    expect(text).toContain("beta.pdf");
  });
});
