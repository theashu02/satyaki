import type { createDataAttachmentReader } from "./validate-data.js";
import path from "node:path";
import { hasPdfMagicHeader, PDF_LIMITS } from "@satyaki/types";
import { DocumentPdfApiError } from "../../errors/document-pdf-api-error.js";
import type {
  DocumentPdfServices,
  UploadedAttachmentKind,
  UploadedAttachmentMeta,
} from "../../model.js";

function generateAttachmentId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let hex = "";
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, "0");
  }
  return `att_${hex}`;
}

const MAX_DATA_UPLOAD_BYTES = 5 * 1024 * 1024;
const ATTACHMENT_ID_RE = /^att_[a-f0-9]{20}$/;

function classifyUploadedAttachment(
  filename: string,
  mimeType: string,
): UploadedAttachmentKind {
  const ext = path.extname(filename).toLowerCase();
  const mime = mimeType.split(";")[0]?.trim().toLowerCase();
  if (ext === ".pdf" || (!ext && mime === "application/pdf")) return "pdf";
  if (ext === ".csv" || mime === "text/csv" || mime === "application/csv")
    return "csv";
  if (ext === ".json" || mime === "application/json" || mime === "text/json")
    return "json";
  throw new DocumentPdfApiError(
    400,
    "UNSUPPORTED_FILE_TYPE",
    "Only PDF (.pdf), CSV (.csv), and JSON (.json) files are supported.",
  );
}

export async function storeUploadedPdfAttachment(
  services: DocumentPdfServices,
  params: {
    ownerId: string;
    chatId?: string;
    file: File;
    signal?: AbortSignal;
    readData: ReturnType<typeof createDataAttachmentReader>;
  },
): Promise<UploadedAttachmentMeta> {
  if (params.file.size <= 0) {
    throw new DocumentPdfApiError(400, "EMPTY_FILE", "Uploaded file is empty.");
  }
  if (params.file.size > PDF_LIMITS.maxUploadBytes) {
    throw new DocumentPdfApiError(
      413,
      "FILE_TOO_LARGE",
      `Uploaded file exceeds maximum allowed size (${PDF_LIMITS.maxUploadBytes} bytes).`,
    );
  }

  const filename = (params.file.name || "attachment")
    .replace(/[/\\]/g, "_")
    .slice(0, 180);
  const kind = classifyUploadedAttachment(filename, params.file.type);
  if (kind !== "pdf" && params.file.size > MAX_DATA_UPLOAD_BYTES) {
    throw new DocumentPdfApiError(
      413,
      "FILE_TOO_LARGE",
      "Uploaded " +
        kind.toUpperCase() +
        " exceeds maximum size (" +
        MAX_DATA_UPLOAD_BYTES +
        " bytes).",
    );
  }
  const bytes =
    kind === "pdf"
      ? new Uint8Array(await params.file.arrayBuffer())
      : await params.readData(params.file, kind, params.signal);
  if (kind === "pdf" && !hasPdfMagicHeader(bytes)) {
    throw new DocumentPdfApiError(
      400,
      "MALFORMED_PDF",
      "Uploaded PDF is missing a valid %PDF- signature.",
    );
  }
  const mimeType = kind === "csv" ? "text/csv" : "application/" + kind;

  const attachmentId = generateAttachmentId();
  const storageKey = `attachments/${attachmentId}.${kind}`;
  const metaKey = `attachments/${attachmentId}.meta.json`;
  const meta: UploadedAttachmentMeta = {
    attachmentId,
    ownerId: params.ownerId,
    ...(params.chatId ? { chatId: params.chatId } : {}),
    filename,
    mimeType,
    kind,
    byteLength: bytes.byteLength,
    storageKey,
    createdAt: new Date().toISOString(),
  };

  try {
    await services.storage.putBytes(storageKey, bytes, mimeType);
    await services.storage.putJson(metaKey, meta);
  } catch (error) {
    await Promise.all([
      services.storage.delete(storageKey),
      services.storage.delete(metaKey),
    ]).catch(() => {});
    throw error;
  }

  return meta;
}

export async function getAuthorizedAttachmentMeta(
  services: DocumentPdfServices,
  ownerId: string,
  attachmentRef: string,
): Promise<UploadedAttachmentMeta> {
  const normalized = attachmentRef
    .trim()
    .replace(/^attachments\//, "")
    .replace(/\.(pdf|csv|json)$/i, "");
  if (!ATTACHMENT_ID_RE.test(normalized)) {
    throw new DocumentPdfApiError(
      400,
      "INVALID_ATTACHMENT",
      "Invalid attachment reference.",
    );
  }
  const metaKey = `attachments/${normalized}.meta.json`;
  const stat = await services.storage.stat(metaKey);
  if (!stat.exists) {
    throw new DocumentPdfApiError(
      404,
      "NOT_FOUND",
      `Attachment "${attachmentRef}" was not found.`,
    );
  }
  const meta = await services.storage.getJson<UploadedAttachmentMeta>(metaKey);
  if (meta.ownerId !== ownerId) {
    throw new DocumentPdfApiError(
      403,
      "FORBIDDEN",
      "Attachment is not accessible to the current user.",
    );
  }
  return meta;
}
