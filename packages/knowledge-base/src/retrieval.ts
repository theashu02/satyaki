import type { DocumentItem, PageIndexClient, PageSearchClient } from "@pageindex/sdk";
import { createTextStreamResponse, stepCountIs, streamText, type ModelMessage } from "ai";
import { DEFAULT_CHAT_MODEL, getModel } from "@satyaki/ai/registry";
import {
  buildPageSearchQueries,
  formatRetrievedPagesPrompt,
  isCatalogListingQuery,
  runScopedPageSearch,
  type PageImageUrlBuilder,
  type PageSearchRetrievalOutcome,
  type RetrievedPageImage,
} from "./search.js";
import { createPageIndexTools } from "./tools.js";
import {
  getDocumentOutlineCached,
  getUserFolderName,
  resolveScopedFolderDocuments,
} from "./user-scope.js";

const MAX_PRELOADED_OUTLINE_DOCS = 8;
const MAX_OUTLINE_CHARS_PER_DOC = 5_000;
const MAX_TOTAL_OUTLINE_CHARS = 15_000;
const MAX_AGENT_STEPS = 5;

function buildSystemPrompt(mode: "hybrid" | "outline", includeStructureTool: boolean): string {
  const retrievalRules =
    mode === "hybrid"
      ? `1. Pre-retrieved high-relevance pages from this user's documents are provided below. If they contain the answer, respond DIRECTLY without calling any tools.
2. Only call pageindex_get_page_content if the retrieved pages explicitly reference another page/table/section you still need (request all needed pages in one call, e.g. "7-9").
3. Only call ${includeStructureTool ? "pageindex_search_pages or pageindex_get_document_structure" : "pageindex_search_pages"} if the pre-retrieved pages did not cover the question.`
      : `1. Use the user's document list and outlines below to identify the exact page(s) immediately.
2. Fetch all relevant pages in a SINGLE pageindex_get_page_content call (e.g. pages: "1-4" or "2,6-8") instead of reading one page at a time.
3. Only call pageindex_search_pages if the outline is truncated or does not clearly indicate which pages answer the question.`;

  return `You are a fast, accurate vectorless RAG assistant. Answer strictly from this user's indexed documents.

Rules:
${retrievalRules}
4. Always cite the exact document name and page number(s) for every claim, e.g. [report.pdf, p. 4].
5. When the user asks for an image, diagram, figure, chart, or visual—or when showing a key diagram/figure from a retrieved page helps illustrate the answer—embed the exact provided \`Page image URL\` (or tool \`image_url\`) inline as standard Markdown: \`![Descriptive caption](URL)\`. Never invent image URLs or output bare filenames like \`[image_1.png]\`.
6. Keep answers clear, grounded, and concise unless the user asks for exhaustive detail. If the answer is not in this user's documents, state that clearly.`;
}

export type RetrievalStrategy = "page-search" | "outline-agent" | "catalog" | "empty" | "indexing";

export interface QueryKnowledgeBaseParams {
  userId?: string;
  folderId?: string;
  messages: ModelMessage[];
  modelId?: string;
  enableVision?: boolean;
  disableReasoning?: boolean;
  retrievalMode?: "hybrid" | "outline";
  maxDocuments?: number;
  topKPages?: number;
  buildPageImageUrl?: PageImageUrlBuilder;
  abortSignal?: AbortSignal;
  client?: PageIndexClient;
  searchClient?: PageSearchClient;
}

export interface RetrievedKnowledgeBaseContext {
  strategy: RetrievalStrategy;
  userId?: string;
  folderId: string;
  client: PageIndexClient;
  completedDocs: DocumentItem[];
  pendingDocs: DocumentItem[];
  searchOutcome?: PageSearchRetrievalOutcome;
  preloadedOutlinesPrompt: string;
  allOutlinesComplete: boolean;
  timingMs: {
    resolveFolderMs: number;
    listDocsMs: number;
    retrieveMs: number;
  };
}

export interface QueryKnowledgeBaseResult {
  strategy: RetrievalStrategy;
  toTextStreamResponse(init?: ResponseInit): Response;
}

const immediateTextResult = (
  text: string,
  strategy: RetrievalStrategy,
): QueryKnowledgeBaseResult => ({
  strategy,
  toTextStreamResponse: (init) => new Response(text, init),
});

function formatProviderError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return /rate limit|429/i.test(message)
    ? "The AI model provider is currently rate-limited. Please try again shortly or switch to another model."
    : "Unable to generate an answer right now. Please try again.";
}

function createSafeTextStreamResponse(
  streamResult: ReturnType<typeof streamText>,
  init?: ResponseInit,
): Response {
  const iterator = streamResult.fullStream[Symbol.asyncIterator]();
  let emittedText = false;

  const stream = new ReadableStream<string>({
    async pull(controller) {
      try {
        while (true) {
          const { done, value: part } = await iterator.next();
          if (done) {
            controller.close();
            return;
          }
          if (part.type === "text-delta") {
            emittedText = true;
            controller.enqueue(part.text);
            return;
          }
          if (part.type === "error" && !emittedText) {
            emittedText = true;
            controller.enqueue(formatProviderError(part.error));
            return;
          }
        }
      } catch (error) {
        console.error("[knowledge-base] stream read error:", error);
        if (!emittedText) controller.enqueue(formatProviderError(error));
        controller.close();
      }
    },
    cancel: (reason) => iterator.return?.(reason).then(() => {}),
  });

  return createTextStreamResponse({ ...init, stream });
}

function formatDocumentCatalog(docs: readonly DocumentItem[], folderPrefix?: string): string {
  const docPath = (name: string) => (folderPrefix ? `${folderPrefix}/${name}` : name);
  const lines = docs.slice(0, 30).map((doc) => {
    const pages = doc.pageNum ? ` (${doc.pageNum} pages)` : "";
    return `- "${docPath(doc.name)}"${pages}`;
  });
  const suffix = docs.length > 30 ? `\n- ...and ${docs.length - 30} more documents` : "";
  return `\n\nUser's indexed documents (${docs.length} total, strictly scoped to this user):\n${lines.join("\n")}${suffix}`;
}

async function buildPreloadedDocContext(
  docs: readonly DocumentItem[],
  client: PageIndexClient,
  abortSignal?: AbortSignal,
  folderPrefix?: string,
) {
  const docPath = (name: string) => (folderPrefix ? `${folderPrefix}/${name}` : name);
  const docsToOutline = docs.slice(0, MAX_PRELOADED_OUTLINE_DOCS);
  const outlines = await Promise.all(
    docsToOutline.map((doc) => getDocumentOutlineCached(doc.id, client, abortSignal)),
  );

  let remaining = MAX_TOTAL_OUTLINE_CHARS;
  let allOutlinesComplete = docs.length <= MAX_PRELOADED_OUTLINE_DOCS;

  const sections = docsToOutline.map((doc, i) => {
    const cached = outlines[i];
    const pages = cached?.pages ?? doc.pageNum;
    const header = `- Document path: "${docPath(doc.name)}"${pages ? ` (${pages} pages)` : ""}`;

    if (!cached?.outline || remaining <= 0) {
      allOutlinesComplete = false;
      return `${header}\n  Outline: (not preloaded — use pageindex_get_document_structure or pageindex_search_pages)`;
    }

    const allowedChars = Math.min(MAX_OUTLINE_CHARS_PER_DOC, remaining);
    remaining -= Math.min(cached.outline.length, allowedChars);
    if (cached.outline.length <= allowedChars) {
      return `${header}\n  Outline:\n${cached.outline}`;
    }

    allOutlinesComplete = false;
    return `${header}\n  Outline (truncated):\n${cached.outline.slice(0, allowedChars)}\n  ...[truncated]`;
  });

  if (docs.length > MAX_PRELOADED_OUTLINE_DOCS) {
    const extraNames = docs
      .slice(MAX_PRELOADED_OUTLINE_DOCS)
      .map((doc) => `"${docPath(doc.name)}"`)
      .join(", ");
    sections.push(`Additional documents in this user's knowledge base: ${extraNames}`);
  }

  return {
    promptSection: `\n\nUser's indexed documents (strictly scoped to this user):\n${sections.join("\n\n")}`,
    allOutlinesComplete,
  };
}

function attachVisionImagesToMessages(
  messages: ModelMessage[],
  images: readonly RetrievedPageImage[],
): ModelMessage[] {
  if (images.length === 0) return messages;

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const target = messages[i];
    if (target?.role !== "user") continue;

    const existingParts =
      typeof target.content === "string"
        ? [{ type: "text" as const, text: target.content }]
        : target.content;
    const visualParts = images.flatMap((img) => [
      { type: "text" as const, text: `Visual render of [${img.docName}, p. ${img.page}]:` },
      {
        type: "file" as const,
        mediaType: img.mimeType,
        data: img.bytes,
        filename: `${img.docName} — page ${img.page}`,
      },
    ]);

    const cloned = [...messages];
    cloned[i] = { role: "user", content: [...existingParts, ...visualParts] };
    return cloned;
  }

  return messages;
}

export async function retrieveKnowledgeBaseContext(
  params: Omit<QueryKnowledgeBaseParams, "modelId" | "disableReasoning">,
): Promise<RetrievedKnowledgeBaseContext> {
  const {
    messages,
    enableVision = false,
    retrievalMode = "hybrid",
    maxDocuments,
    topKPages,
    abortSignal,
  } = params;

  const scope = await resolveScopedFolderDocuments(params);
  if (!scope) {
    throw new Error("Knowledge base query requires either userId or folderId.");
  }
  const { userId, folderId, client, docs, resolveFolderMs, listDocsMs } = scope;

  const completedDocs: DocumentItem[] = [];
  const pendingDocs: DocumentItem[] = [];
  for (const doc of docs) {
    if (doc.status === "completed") completedDocs.push(doc);
    else if (doc.status !== "failed") pendingDocs.push(doc);
  }

  const retrieveStartedAt = performance.now();
  const buildContext = (
    strategy: RetrievalStrategy,
    fields: Pick<
      RetrievedKnowledgeBaseContext,
      "preloadedOutlinesPrompt" | "allOutlinesComplete"
    > & { searchOutcome?: PageSearchRetrievalOutcome },
  ): RetrievedKnowledgeBaseContext => ({
    strategy,
    userId,
    folderId,
    client,
    completedDocs,
    pendingDocs,
    ...fields,
    timingMs: {
      resolveFolderMs,
      listDocsMs,
      retrieveMs: Math.round(performance.now() - retrieveStartedAt),
    },
  });

  if (completedDocs.length === 0) {
    return buildContext(pendingDocs.length > 0 ? "indexing" : "empty", {
      preloadedOutlinesPrompt: "",
      allOutlinesComplete: true,
    });
  }

  const folderPrefix = userId ? getUserFolderName(userId) : undefined;

  if (isCatalogListingQuery(messages)) {
    return buildContext("catalog", {
      preloadedOutlinesPrompt: formatDocumentCatalog(completedDocs, folderPrefix),
      allOutlinesComplete: true,
    });
  }

  if (retrievalMode === "hybrid") {
    const searchOutcome = await runScopedPageSearch({
      folderId,
      completedDocs,
      queries: buildPageSearchQueries(messages),
      client,
      searchClient: params.searchClient,
      maxDocuments,
      topKPages,
      enableVision,
      signal: abortSignal,
    });

    if (searchOutcome.pages.length > 0) {
      return buildContext("page-search", {
        searchOutcome,
        preloadedOutlinesPrompt: formatDocumentCatalog(completedDocs, folderPrefix),
        allOutlinesComplete: completedDocs.length <= MAX_PRELOADED_OUTLINE_DOCS,
      });
    }

    if (searchOutcome.error) {
      console.warn(
        "[knowledge-base] Page Search unavailable, falling back to outline agent:",
        searchOutcome.error,
      );
    }
  }

  const { promptSection, allOutlinesComplete } = await buildPreloadedDocContext(
    completedDocs,
    client,
    abortSignal,
    folderPrefix,
  );
  return buildContext("outline-agent", {
    preloadedOutlinesPrompt: promptSection,
    allOutlinesComplete,
  });
}

function formatFastPathText(ctx: RetrievedKnowledgeBaseContext): string | null {
  if (ctx.strategy === "indexing") {
    const names = ctx.pendingDocs.map((doc) => `"${doc.name}"`).join(", ");
    return `Your document(s) (${names}) are still being indexed. Please try your question again in a few seconds.`;
  }
  if (ctx.strategy === "empty") {
    return "No indexed documents were found in your knowledge base yet. Upload a PDF or TXT document first to start chatting.";
  }
  if (ctx.strategy === "catalog") {
    const lines = ctx.completedDocs.map(
      (doc, idx) => `${idx + 1}. **${doc.name}**${doc.pageNum ? ` (${doc.pageNum} pages)` : ""}`,
    );
    const pendingNote =
      ctx.pendingDocs.length > 0
        ? `\n\nStill indexing: ${ctx.pendingDocs.map((d) => `**${d.name}**`).join(", ")}.`
        : "";
    return `Here are the documents in your knowledge base:\n\n${lines.join("\n")}${pendingNote}`;
  }
  return null;
}

export async function queryKnowledgeBase(
  params: QueryKnowledgeBaseParams,
): Promise<QueryKnowledgeBaseResult> {
  const {
    messages,
    modelId = DEFAULT_CHAT_MODEL,
    enableVision = false,
    disableReasoning = true,
    abortSignal,
  } = params;

  const ctx = await retrieveKnowledgeBaseContext(params);
  const fastPathText = formatFastPathText(ctx);
  if (fastPathText !== null) {
    return immediateTextResult(fastPathText, ctx.strategy);
  }

  const defaultFolderPrefix = ctx.userId ? getUserFolderName(ctx.userId) : undefined;
  const docIdByPath = new Map(
    ctx.completedDocs.flatMap((doc): Array<[string, string]> =>
      defaultFolderPrefix
        ? [
            [doc.name, doc.id],
            [`${defaultFolderPrefix}/${doc.name}`, doc.id],
          ]
        : [[doc.name, doc.id]],
    ),
  );

  const toolMode = ctx.allOutlinesComplete ? "direct" : "full";
  const isPageSearch = ctx.strategy === "page-search";
  const retrievedSection = isPageSearch
    ? formatRetrievedPagesPrompt(ctx.searchOutcome?.pages ?? [], params.buildPageImageUrl)
    : "";
  const system = `${buildSystemPrompt(isPageSearch ? "hybrid" : "outline", toolMode === "full")}${ctx.preloadedOutlinesPrompt}${retrievedSection}`;

  const streamResult = streamText({
    model: getModel(modelId, { disableReasoning }),
    system,
    messages: attachVisionImagesToMessages(messages, ctx.searchOutcome?.images ?? []),
    tools: createPageIndexTools(ctx.folderId, {
      enableVision,
      client: ctx.client,
      mode: toolMode,
      defaultFolderPrefix,
      docIdByPath,
      buildPageImageUrl: params.buildPageImageUrl,
    }),
    stopWhen: stepCountIs(MAX_AGENT_STEPS),
    abortSignal,
    onError: ({ error }) => {
      console.error("[knowledge-base] streamText error:", error);
    },
  });

  return {
    strategy: ctx.strategy,
    toTextStreamResponse: (init) => createSafeTextStreamResponse(streamResult, init),
  };
}
