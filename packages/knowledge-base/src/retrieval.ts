import type { PageIndexClient } from "@pageindex/sdk";
import { streamText, stepCountIs, type ModelMessage } from "ai";
import { DEFAULT_CHAT_MODEL, getModel } from "@satyaki/ai/registry";
import { createPageIndexClient } from "./client.js";
import { createPageIndexTools } from "./tools.js";

const SYSTEM_PROMPT = `You are a knowledge base assistant. Answer strictly using the provided PageIndex tools.

Retrieval workflow:
1. Call pageindex_browse_documents first (free) to see available files.
2. Only call pageindex_search_documents if there are many files and filenames aren't enough to choose.
3. Call pageindex_get_document_structure on the relevant document(s) to find likely sections and page numbers.
4. Read the relevant pages with pageindex_get_page_content (or call pageindex_search_pages first if the outline is ambiguous).
5. Always cite the exact document name and page number(s) for every claim, e.g. [handbook.pdf, p. 12].
6. If the answer is not in the indexed documents, state clearly that you could not find it.`;

export interface QueryKnowledgeBaseParams {
  folderId?: string;
  messages: ModelMessage[];
  modelId?: string;
  enableVision?: boolean;
  abortSignal?: AbortSignal;
  client?: PageIndexClient;
}

export function queryKnowledgeBase(params: QueryKnowledgeBaseParams) {
  const {
    folderId,
    messages,
    modelId = DEFAULT_CHAT_MODEL,
    enableVision = false,
    abortSignal,
  } = params;

  const ownsClient = !params.client;
  const client =
    params.client ??
    createPageIndexClient(folderId ? { folderScope: folderId } : undefined);

  let closed = false;
  const closeOwnedClient = () => {
    if (!ownsClient || closed) return;
    closed = true;
    void client.close().catch(() => {});
  };

  const tools = createPageIndexTools(folderId, { enableVision, client });

  try {
    return streamText({
      model: getModel(modelId),
      system: SYSTEM_PROMPT,
      messages,
      tools,
      stopWhen: stepCountIs(10),
      abortSignal,
      onFinish: closeOwnedClient,
      onAbort: closeOwnedClient,
      onError: closeOwnedClient,
    });
  } catch (error) {
    closeOwnedClient();
    throw error;
  }
}
