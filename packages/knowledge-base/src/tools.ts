import type { PageIndexClient, PagePicture } from "@pageindex/sdk";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { createTtlCache } from "./cache.js";
import { createPageIndexClient } from "./client.js";
import type { PageImageUrlBuilder } from "./search.js";

const PAGE_CONTENT_CACHE_TTL_MS = 5 * 60_000;

interface CompactPageContentItem {
  page: number;
  text: string;
  image_url?: string;
}

interface CompactPageContentResult {
  doc_name: string;
  path?: string;
  total_pages?: number;
  returned_pages?: string;
  picture_pages?: string;
  content: CompactPageContentItem[];
}

interface CompactViewPagesResult {
  doc_name: string;
  path?: string;
  total_pages?: number;
  returned_pages?: string;
  content: CompactPageContentItem[];
  pictures: PagePicture[];
}

const pageContentCache = createTtlCache<CompactPageContentResult>();

export interface CreatePageIndexToolsOptions {
  enableVision?: boolean;
  client?: PageIndexClient;
  mode?: "direct" | "full";
  defaultFolderPrefix?: string;
  docIdByPath?: ReadonlyMap<string, string>;
  buildPageImageUrl?: PageImageUrlBuilder;
}

export function createPageIndexTools(
  folderId?: string,
  options?: CreatePageIndexToolsOptions,
): ToolSet {
  const client =
    options?.client ?? createPageIndexClient(folderId ? { folderScope: folderId } : undefined);
  const mode = options?.mode ?? "full";
  const scopeKey = folderId ?? "root";
  const defaultPrefix = options?.defaultFolderPrefix?.replace(/^\/+|\/+$/g, "");

  const normalizePath = (rawPath: string): string => {
    const trimmed = rawPath.trim().replace(/^\/+|\/+$/g, "");
    if (
      !defaultPrefix ||
      !trimmed ||
      trimmed === defaultPrefix ||
      trimmed.startsWith(`${defaultPrefix}/`)
    ) {
      return trimmed;
    }
    return `${defaultPrefix}/${trimmed}`;
  };

  const resolvePageImageUrl = (
    candidates: readonly (string | undefined)[],
    page: number,
  ): string | undefined => {
    if (!options?.buildPageImageUrl || !options.docIdByPath) return undefined;
    for (const candidate of candidates) {
      if (!candidate) continue;
      const docId = options.docIdByPath.get(candidate);
      if (docId) return options.buildPageImageUrl(docId, page);
    }
    return undefined;
  };

  const attachImageUrls = (
    items: readonly { page: number; text: string }[],
    candidates: readonly (string | undefined)[],
  ): CompactPageContentItem[] =>
    items.map(({ page, text }) => {
      const imageUrl = resolvePageImageUrl(candidates, page);
      return imageUrl ? { page, text, image_url: imageUrl } : { page, text };
    });

  const formatCompactPageMeta = (raw: {
    doc_name: string;
    path?: string;
    total_pages?: number;
    returned_pages?: string;
  }) => ({
    doc_name: raw.doc_name,
    ...(raw.path && { path: raw.path }),
    ...(raw.total_pages !== undefined && { total_pages: raw.total_pages }),
    ...(raw.returned_pages && { returned_pages: raw.returned_pages }),
  });

  const pageTools: ToolSet = {
    pageindex_get_page_content: tool({
      description:
        'Read the text content of specific pages in a document (and their renderable image_url when available). Request only the relevant pages (prefer 1-4 targeted pages per call, e.g. "2-4" or "3,7").',
      inputSchema: z.object({
        path: z.string().describe("The document's library path"),
        pages: z.string().describe('Page spec such as "5", "3,7", or "2-4"'),
      }),
      execute: async (params): Promise<CompactPageContentResult> => {
        const path = normalizePath(params.path);
        const cacheKey = `${scopeKey}::${path}::${params.pages}`;
        let base = pageContentCache.get(cacheKey);
        if (!base) {
          const raw = await client.tools.getPageContent({ ...params, path });
          base = {
            ...formatCompactPageMeta(raw),
            ...(raw.picture_pages && { picture_pages: raw.picture_pages }),
            content: (raw.content ?? []).map(({ page, text }) => ({ page, text })),
          };
          pageContentCache.set(cacheKey, base, PAGE_CONTENT_CACHE_TTL_MS);
        }

        const candidates = [base.path, path, base.doc_name, params.path];
        return {
          ...base,
          content: attachImageUrls(base.content, candidates),
        };
      },
    }),

    pageindex_search_pages: tool({
      description:
        "Find exact page numbers within one document that answer specific questions (PRICED). Only use when the outline does not make the relevant page numbers clear.",
      inputSchema: z.object({
        path: z.string().describe("The document's library path"),
        questions: z.array(z.string()).min(1).max(10),
      }),
      execute: async (params) =>
        client.tools.searchPages({ ...params, path: normalizePath(params.path) }),
    }),
  };

  const discoveryTools: ToolSet =
    mode === "full"
      ? {
          pageindex_browse_documents: tool({
            description: "List folders and documents in the user's knowledge base (FREE).",
            inputSchema: z.object({
              path: z
                .string()
                .optional()
                .describe("Optional subfolder path to browse; omit for root"),
            }),
            execute: async (params) =>
              client.tools.browseDocuments(
                params.path ? { path: normalizePath(params.path) } : params,
              ),
          }),

          pageindex_search_documents: tool({
            description:
              "Find documents likely to answer each question (PRICED). Only use when there are too many documents to pick from the list.",
            inputSchema: z.object({
              questions: z.array(z.string()).min(1).max(10).describe("Targeted search questions"),
              topK: z.number().int().min(1).max(50).optional(),
            }),
            execute: async (params) => client.tools.searchDocuments(params),
          }),

          pageindex_get_document_structure: tool({
            description:
              "Get a document's outline (section headings and page numbers) when its outline is not already provided.",
            inputSchema: z.object({
              path: z.string().describe("The document's library path"),
              part: z
                .number()
                .int()
                .min(1)
                .optional()
                .describe("Part number for very large outlines"),
            }),
            execute: async (params) =>
              client.tools.getDocumentStructure({ ...params, path: normalizePath(params.path) }),
          }),
        }
      : {};

  const visionTools: ToolSet = options?.enableVision
    ? {
        pageindex_view_pages: tool({
          description:
            "Inspect up to 5 pages visually (images + text + image_url). Use when a page contains charts, diagrams, or complex tables.",
          inputSchema: z.object({
            path: z.string().describe("The document's library path"),
            pages: z.string().describe('Up to 5 pages, e.g. "4" or "4-6"'),
          }),
          execute: async (params): Promise<CompactViewPagesResult> => {
            const path = normalizePath(params.path);
            const raw = await client.tools.viewPages({ ...params, path });
            const candidates = [raw.path, path, raw.doc_name, params.path];
            return {
              ...formatCompactPageMeta(raw),
              content: attachImageUrls(raw.content ?? [], candidates),
              pictures: raw.pictures ?? [],
            };
          },
          toModelOutput: ({ output }) => {
            const { pictures, ...metadata } = output;
            return {
              type: "content",
              value: [
                { type: "text", text: JSON.stringify(metadata) },
                ...pictures.map((pic) => ({
                  type: "file" as const,
                  mediaType: pic.mimeType || "image/jpeg",
                  data: { type: "data" as const, data: pic.data },
                  filename: `${output.doc_name} — page ${pic.page}`,
                })),
              ],
            };
          },
        }),
      }
    : {};

  return {
    ...discoveryTools,
    ...pageTools,
    ...visionTools,
  };
}
