export { createPageIndexClient, createScopedPageIndexClient } from "./client.js";
export { PageIndexClient, PageSearchClient, type PageIndexClientConfig } from "@pageindex/sdk";
export { createPageIndexTools, type CreatePageIndexToolsOptions } from "./tools.js";
export {
  buildPageSearchQueries,
  clearPageSearchCache,
  detectImageMimeType,
  formatRetrievedPagesPrompt,
  isCatalogListingQuery,
  runScopedPageSearch,
  type PageImageUrlBuilder,
  type PageSearchRetrievalOutcome,
  type RetrievedPageExcerpt,
  type RetrievedPageImage,
  type RunPageSearchOptions,
} from "./search.js";
export {
  queryKnowledgeBase,
  retrieveKnowledgeBaseContext,
  type QueryKnowledgeBaseParams,
  type QueryKnowledgeBaseResult,
  type RetrievalStrategy,
  type RetrievedKnowledgeBaseContext,
} from "./retrieval.js";
export { processDocument, type DocumentJobData, type DocumentProcessResult } from "./pipeline.js";
export {
  closePooledPageIndexClients,
  getDocumentOutlineCached,
  getPooledPageIndexClient,
  getUserDocumentPageImage,
  getUserFolderName,
  invalidateUserFolderCache,
  listFolderDocumentsCached,
  listRecordedUserDocuments,
  normalizeKnowledgeBaseUserId,
  recordUserDocument,
  resetCachedUserFolderId,
  resolveUserFolderId,
  type CachedOutline,
  type DocumentPageImage,
  type GetUserDocumentPageImageParams,
  type UserDocumentRecord,
} from "./user-scope.js";
export {
  KNOWLEDGE_BASE_QUEUE_NAME,
  createValkeyConnection,
  createDocumentQueue,
  enqueueDocument,
  createDocumentWorker,
} from "./worker.js";
