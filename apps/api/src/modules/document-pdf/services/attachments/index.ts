import path from "node:path";
import { hasPdfMagicHeader, PDF_LIMITS } from "@satyaki/types";
import { DocumentPdfApiError } from "../../errors/document-pdf-api-error.js";
import type {
  DocumentPdfServices,
  UploadedAttachmentKind,
  UploadedAttachmentMeta,
} from "../../model.js";

function generateAttachmentId(): string {
  const buf = Buffer.allocUnsafe(10);
  crypto.getRandomValues(buf);
  return `att_${buf.toString("hex")}`;
}

function isValidNonEmptyTextBytes(bytes: Uint8Array): boolean {
  let hasNonWhitespace = false;
  for (let i = 0; i < bytes.byteLength; i += 1) {
    const b = bytes[i]!;
    if (b === 0) return false;
    if (b !== 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) {
      hasNonWhitespace = true;
    }
  }
  return hasNonWhitespace;
}

const MAX_TXT_UPLOAD_BYTES = 5 * 1024 * 1024;
const ATTACHMENT_ID_RE = /^att_[a-f0-9]{20}$/;

function classifyUploadedAttachment(
  filename: string,
  mimeType: string,
): UploadedAttachmentKind {
  const ext = path.extname(filename).toLowerCase();
  const mime = mimeType.split(";")[0]?.trim().toLowerCase();
  if (ext === ".pdf" || (!ext && mime === "application/pdf")) return "pdf";
  if (ext === ".txt" || (!ext && mime === "text/plain")) return "txt";
  throw new DocumentPdfApiError(
    400,
    "UNSUPPORTED_FILE_TYPE",
    "Only PDF (.pdf) and TXT (.txt) files are supported.",
  );
}

export async function storeUploadedPdfAttachment(
  services: DocumentPdfServices,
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
  const kind = classifyUploadedAttachment(filename, params.file.type);
  if (kind === "txt" && params.file.size > MAX_TXT_UPLOAD_BYTES) {
    throw new DocumentPdfApiError(
      413,
      "FILE_TOO_LARGE",
      `Uploaded TXT exceeds maximum size (${MAX_TXT_UPLOAD_BYTES} bytes).`,
    );
  }

  // Reject malformed PDFs using only the first 8 bytes before buffering the full file.
  if (kind === "pdf") {
    const header = new Uint8Array(await params.file.slice(0, 8).arrayBuffer());
    if (!hasPdfMagicHeader(header)) {
      throw new DocumentPdfApiError(
        400,
        "MALFORMED_PDF",
        "Uploaded PDF is missing a valid %PDF- signature.",
      );
    }
  }

  const bytes = new Uint8Array(await params.file.arrayBuffer());
  if (kind === "txt" && !isValidNonEmptyTextBytes(bytes)) {
    throw new DocumentPdfApiError(
      400,
      "INVALID_TXT",
      "Uploaded TXT file is empty or contains binary bytes.",
    );
  }
  const mimeType = kind === "txt" ? "text/plain" : "application/pdf";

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
    .replace(/\.(pdf|txt)$/i, "");
  if (!ATTACHMENT_ID_RE.test(normalized)) {
    throw new DocumentPdfApiError(
      400,
      "INVALID_ATTACHMENT",
      "Invalid attachment reference.",
    );
  }
  const metaKey = `attachments/${normalized}.meta.json`;
  let meta: UploadedAttachmentMeta;
  try {
    meta = await services.storage.getJson<UploadedAttachmentMeta>(metaKey);
  } catch {
    throw new DocumentPdfApiError(
      404,
      "NOT_FOUND",
      `Attachment "${attachmentRef}" was not found.`,
    );
  }
  if (meta.ownerId !== ownerId) {
    throw new DocumentPdfApiError(
      403,
      "FORBIDDEN",
      "Attachment is not accessible to the current user.",
    );
  }
  return meta;
}
