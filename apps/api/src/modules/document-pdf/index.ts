export { createDocumentPdfRoutes } from "./routes.js";
export type {
  DocumentPdfRoutesDeps,
  DocumentPdfServices,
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
export {
  getAuthorizedAttachmentMeta,
  storeUploadedPdfAttachment,
} from "./services/attachments/index.js";
