export { createDocumentPdfRoutes } from "./routes.js";
export type {
  CompileManualInput,
  DocumentPdfRoutesDeps,
  UploadedAttachmentKind,
  UploadedAttachmentMeta,
} from "./model.js";
export { DocumentPdfApiError } from "./errors/document-pdf-api-error.js";
export {
  getAuthorizedDocument,
  getAuthorizedRevision,
  getDocumentWithRevisions,
  parsePositiveVersion,
  sanitizeTexFilenameForHeader,
} from "./services/documents/index.js";
export { compileManualTex } from "./services/manual-compilation/index.js";
export {
  getAuthorizedAttachmentMeta,
  storeUploadedPdfAttachment,
} from "./services/attachments/index.js";
