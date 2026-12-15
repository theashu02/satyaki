import { randomBytes } from "node:crypto";
import path from "node:path";
import type { DocumentAgentServices } from "@satyaki/ai-agents";
import { hasPdfMagicHeader, PDF_LIMITS } from "@satyaki/types";
import { DocumentPdfApiError } from "../../errors/document-pdf-api-error.js";
import type {
  UploadedAttachmentKind,
  UploadedAttachmentMeta,
} from "../../model.js";

const MAX_DATA_UPLOAD_BYTES = 5 * 1024 * 1024;
const ATTACHMENT_ID_RE = /^att_[a-f0-9]{20}$/;

const PDF_MIME_TYPES = new Set(["application/pdf"]);
const CSV_MIME_TYPES = new Set([
  "text/csv",
  "application/csv",
  "text/plain",
  "application/vnd.ms-excel",
]);
const JSON_MIME_TYPES = new Set([
  "application/json",
  "text/json",
  "text/plain",
]);

function classifyUploadedAttachment(params: {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}): { kind: UploadedAttachmentKind; ext: string; normalizedMime: string } {
  const ext = path.extname(params.filename).toLowerCase();
  const mime = params.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";

  if (
    ext === ".pdf" ||
    (PDF_MIME_TYPES.has(mime) && (!ext || ext === ".pdf"))
  ) {
    if (params.bytes.byteLength > PDF_LIMITS.maxUploadBytes) {
      throw new DocumentPdfApiError(
        413,
        "FILE_TOO_LARGE",
        `Uploaded PDF exceeds maximum size (${PDF_LIMITS.maxUploadBytes} bytes).`,
      );
    }
    if (!hasPdfMagicHeader(params.bytes)) {
      throw new DocumentPdfApiError(
        400,
        "MALFORMED_PDF",
        "Uploaded PDF is missing a valid %PDF- signature.",
      );
    }
    return {
      kind: "pdf",
      ext: "pdf",
      normalizedMime: "application/pdf",
    };
  }

  if (
    ext === ".csv" ||
    mime === "text/csv" ||
    mime === "application/csv" ||
    (CSV_MIME_TYPES.has(mime) && ext === ".csv")
  ) {
    if (params.bytes.byteLength > MAX_DATA_UPLOAD_BYTES) {
      throw new DocumentPdfApiError(
        413,
        "FILE_TOO_LARGE",
        `Uploaded CSV exceeds maximum size (${MAX_DATA_UPLOAD_BYTES} bytes).`,
      );
    }
    const text = new TextDecoder("utf8", { fatal: false }).decode(params.bytes);
    if (text.includes("\0") || !text.trim()) {
      throw new DocumentPdfApiError(
        400,
        "INVALID_CSV",
        "Uploaded CSV file is empty or contains invalid binary bytes.",
      );
    }
    return {
      kind: "csv",
      ext: "csv",
      normalizedMime: "text/csv",
    };
  }

  if (
    ext === ".json" ||
    mime === "application/json" ||
    mime === "text/json" ||
    (JSON_MIME_TYPES.has(mime) && ext === ".json")
  ) {
    if (params.bytes.byteLength > MAX_DATA_UPLOAD_BYTES) {
      throw new DocumentPdfApiError(
        413,
        "FILE_TOO_LARGE",
        `Uploaded JSON exceeds maximum size (${MAX_DATA_UPLOAD_BYTES} bytes).`,
      );
    }
    const text = new TextDecoder("utf8", { fatal: false }).decode(params.bytes);
    try {
      JSON.parse(text);
    } catch {
      throw new DocumentPdfApiError(
        400,
        "INVALID_JSON",
        "Uploaded JSON file is not valid JSON.",
      );
    }
    return {
      kind: "json",
      ext: "json",
      normalizedMime: "application/json",
    };
  }

  throw new DocumentPdfApiError(
    400,
    "UNSUPPORTED_FILE_TYPE",
    "Only PDF (.pdf), CSV (.csv), and JSON (.json) files are supported.",
  );
}

export async function storeUploadedPdfAttachment(
  services: DocumentAgentServices,
  params: {
    ownerId: string;
    chatId?: string;
    file: File;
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
  const bytes = new Uint8Array(await params.file.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new DocumentPdfApiError(400, "EMPTY_FILE", "Uploaded file is empty.");
  }

  const classified = classifyUploadedAttachment({
    filename,
    mimeType: params.file.type || "",
    bytes,
  });

  const attachmentId = `att_${randomBytes(10).toString("hex")}`;
  const storageKey = `attachments/${attachmentId}.${classified.ext}`;
  const metaKey = `attachments/${attachmentId}.meta.json`;
  const meta: UploadedAttachmentMeta = {
    attachmentId,
    ownerId: params.ownerId,
    ...(params.chatId ? { chatId: params.chatId } : {}),
    filename,
    mimeType: classified.normalizedMime,
    kind: classified.kind,
    byteLength: bytes.byteLength,
    storageKey,
    createdAt: new Date().toISOString(),
  };

  try {
    await services.storage.putBytes(
      storageKey,
      bytes,
      classified.normalizedMime,
    );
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
  services: DocumentAgentServices,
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
