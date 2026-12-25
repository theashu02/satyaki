export {
  createPageIndexClient,
  createScopedPageIndexClient,
} from "./client.js";
export { PageIndexClient, type PageIndexClientConfig } from "@pageindex/sdk";
export { createPageIndexTools } from "./tools.js";
export {
  queryKnowledgeBase,
  type QueryKnowledgeBaseParams,
} from "./retrieval.js";
export {
  processDocument,
  type DocumentJobData,
  type DocumentProcessResult,
} from "./pipeline.js";
export {
  KNOWLEDGE_BASE_QUEUE_NAME,
  createValkeyConnection,
  createDocumentQueue,
  enqueueDocument,
  createDocumentWorker,
} from "./worker.js";
