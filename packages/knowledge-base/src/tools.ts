import type { PageIndexClient } from "@pageindex/sdk";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { createPageIndexClient } from "./client.js";

export function createPageIndexTools(
  folderId?: string,
  options?: { enableVision?: boolean; client?: PageIndexClient },
): ToolSet {
  const client =
    options?.client ??
    createPageIndexClient(folderId ? { folderScope: folderId } : undefined);

  const baseTools = {
    pageindex_browse_documents: tool({
      description:
        "List folders and documents in the knowledge base (FREE). Always call this first to see available document library paths.",
      inputSchema: z.object({
        path: z
          .string()
          .optional()
          .describe("Optional subfolder path to browse; omit for root"),
      }),
      execute: async (params) => client.tools.browseDocuments(params),
    }),

    pageindex_search_documents: tool({
      description:
        "Find documents likely to answer each question (PRICED). Only use this when there are too many documents to pick from browsing.",
      inputSchema: z.object({
        questions: z
          .array(z.string())
          .min(1)
          .describe("Targeted search questions"),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (params) => client.tools.searchDocuments(params),
    }),

    pageindex_get_document_structure: tool({
      description:
        "Get a document's outline (section headings and page numbers). Use this before reading pages or searching pages.",
      inputSchema: z.object({
        path: z.string().describe("The document's library path from browse/search"),
        part: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Part number for very large outlines"),
      }),
      execute: async (params) => client.tools.getDocumentStructure(params),
    }),

    pageindex_search_pages: tool({
      description:
        "Find exact page numbers within one document that answer specific questions (PRICED). Returns page numbers and relevance, not text—follow up with pageindex_get_page_content.",
      inputSchema: z.object({
        path: z.string().describe("The document's library path"),
        questions: z.array(z.string()).min(1),
      }),
      execute: async (params) => client.tools.searchPages(params),
    }),

    pageindex_get_page_content: tool({
      description: "Read the text content of specific pages in a document.",
      inputSchema: z.object({
        path: z.string().describe("The document's library path"),
        pages: z
          .string()
          .describe('Page spec such as "5", "3,7,10", or "5-10"'),
      }),
      execute: async (params) => client.tools.getPageContent(params),
    }),
  };

  if (options?.enableVision) {
    return {
      ...baseTools,
      pageindex_view_pages: tool({
        description:
          "Inspect up to 5 pages visually (images + text). Use when a page contains charts, diagrams, or complex tables.",
        inputSchema: z.object({
          path: z.string().describe("The document's library path"),
          pages: z.string().describe('Up to 5 pages, e.g. "4" or "4-6"'),
        }),
        execute: async (params) => client.tools.viewPages(params),
      }),
    };
  }

  return baseTools;
}
