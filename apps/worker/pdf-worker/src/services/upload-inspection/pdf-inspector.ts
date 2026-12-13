import {
  hasPdfMagicHeader,
  normalizePdfRotation,
  PDF_LIMITS,
  PDF_PARSER_VERSION,
  type PdfErrorCode,
  type PdfFieldDescriptor,
  type PdfPageIndexRecord,
  type PdfPageSummary,
} from "@satyaki/types";
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFRadioGroup,
  PDFSignature,
  PDFTextField,
} from "pdf-lib";
import { extractText, getDocumentProxy } from "unpdf";

const LOW_TEXT_SCAN_THRESHOLD = 25;

export class PdfUploadInspectionError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = "PdfUploadInspectionError";
    this.code = code;
  }
}

export interface InspectedPdfResult {
  pageCount: number;
  isSigned: boolean;
  hasUnsupportedForms: boolean;
  flaggedScanPages: number[];
  fields: PdfFieldDescriptor[];
  pages: PdfPageSummary[];
}

function detectRawEncryptionMarker(bytes: Uint8Array): boolean {
  // Inspect trailer/header ASCII tokens safely for /Encrypt dictionary entries
  const sample = new TextDecoder("latin1").decode(bytes);
  return /\/Encrypt\b/.test(sample);
}

function detectRawSignatureMarker(bytes: Uint8Array): boolean {
  const sample = new TextDecoder("latin1").decode(bytes);
  return /\/ByteRange\s*\[/.test(sample) || /\/FT\s*\/Sig\b/.test(sample);
}

export async function inspectUploadedPdf(
  pdfBytes: Uint8Array,
): Promise<InspectedPdfResult> {
  if (pdfBytes.byteLength === 0 || !hasPdfMagicHeader(pdfBytes)) {
    throw new PdfUploadInspectionError(
      "MALFORMED_PDF",
      "Uploaded file does not have a valid %PDF- signature.",
    );
  }

  if (pdfBytes.byteLength > PDF_LIMITS.maxUploadBytes) {
    throw new PdfUploadInspectionError(
      "FILE_TOO_LARGE",
      `Uploaded PDF exceeds maximum size of ${PDF_LIMITS.maxUploadBytes} bytes.`,
    );
  }

  let pdfLibDoc: PDFDocument;
  let pageCount: number;
  try {
    pdfLibDoc = await PDFDocument.load(pdfBytes, {
      ignoreEncryption: false,
      throwOnInvalidObject: true,
    });
    if (pdfLibDoc.isEncrypted || detectRawEncryptionMarker(pdfBytes)) {
      throw new PdfUploadInspectionError(
        "ENCRYPTED_PDF",
        "Encrypted or password-protected PDFs are not supported in the MVP.",
      );
    }
    pageCount = pdfLibDoc.getPageCount();
  } catch (error) {
    if (error instanceof PdfUploadInspectionError) {
      throw error;
    }
    const msg = error instanceof Error ? error.message.toLowerCase() : "";
    if (msg.includes("encrypt") || detectRawEncryptionMarker(pdfBytes)) {
      throw new PdfUploadInspectionError(
        "ENCRYPTED_PDF",
        "Encrypted or password-protected PDFs are not supported in the MVP.",
      );
    }
    throw new PdfUploadInspectionError(
      "MALFORMED_PDF",
      "Uploaded PDF could not be parsed safely.",
    );
  }

  if (pageCount < 1) {
    throw new PdfUploadInspectionError(
      "MALFORMED_PDF",
      "Uploaded PDF has zero pages.",
    );
  }
  if (pageCount > PDF_LIMITS.maxPages) {
    throw new PdfUploadInspectionError(
      "PAGE_LIMIT_EXCEEDED",
      `Uploaded PDF has ${pageCount} pages, exceeding the limit of ${PDF_LIMITS.maxPages}.`,
    );
  }

  let isSigned = detectRawSignatureMarker(pdfBytes);
  let hasUnsupportedForms = false;
  const fields: PdfFieldDescriptor[] = [];

  try {
    const form = pdfLibDoc.getForm();
    if (form.acroForm.dict.has(PDFName.of("XFA"))) {
      hasUnsupportedForms = true;
    }

    for (const field of form.getFields()) {
      const name = field.getName();
      const readOnly = field.isReadOnly();
      const required = field.isRequired();

      if (field instanceof PDFSignature) {
        isSigned = true;
        fields.push({
          name,
          kind: "signature",
          readOnly: true,
          required,
          supported: false,
        });
      } else if (field instanceof PDFTextField) {
        fields.push({
          name,
          kind: "text",
          readOnly,
          required,
          maxLength: field.getMaxLength(),
          value: field.getText() ?? "",
          supported: !readOnly,
        });
      } else if (field instanceof PDFCheckBox) {
        fields.push({
          name,
          kind: "checkbox",
          readOnly,
          required,
          value: field.isChecked(),
          supported: !readOnly,
        });
      } else if (field instanceof PDFRadioGroup) {
        hasUnsupportedForms = true;
        fields.push({
          name,
          kind: "radio",
          readOnly,
          required,
          supported: false,
        });
      } else if (field instanceof PDFDropdown) {
        hasUnsupportedForms = true;
        fields.push({
          name,
          kind: "dropdown",
          readOnly,
          required,
          supported: false,
        });
      } else {
        hasUnsupportedForms = true;
        fields.push({
          name,
          kind: "unknown",
          readOnly,
          required,
          supported: false,
        });
      }
    }
  } catch {
    // PDF without an AcroForm is normal
  }

  let pagesText: string[];
  let proxy: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    proxy = await getDocumentProxy(new Uint8Array(pdfBytes));
    const extracted = await extractText(proxy, { mergePages: false });
    pagesText = Array.isArray(extracted.text)
      ? extracted.text
      : [String(extracted.text ?? "")];
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : "";
    if (msg.includes("password") || msg.includes("encrypt")) {
      throw new PdfUploadInspectionError(
        "ENCRYPTED_PDF",
        "Encrypted or password-protected PDFs are not supported in the MVP.",
      );
    }
    throw new PdfUploadInspectionError(
      "MALFORMED_PDF",
      "Uploaded PDF failed text and page structure inspection.",
    );
  } finally {
    const closable = proxy as {
      destroy?: () => Promise<void>;
      cleanup?: () => Promise<void>;
    } | null;
    if (closable?.destroy) {
      await closable.destroy();
    } else if (closable?.cleanup) {
      await closable.cleanup();
    }
  }

  const pages: PdfPageSummary[] = [];
  const flaggedScanPages: number[] = [];

  for (let i = 0; i < pageCount; i++) {
    const page = pdfLibDoc.getPage(i);
    const { width, height } = page.getSize();
    const rotation = normalizePdfRotation(page.getRotation().angle);
    const cropBox = page.getCropBox();
    const rawText = (pagesText[i] ?? "").slice(0, PDF_LIMITS.maxTextBytesPerPage);
    const trimmedText = rawText.replace(/\s+/g, " ").trim();
    const charCount = trimmedText.length;
    const needsOcrOrVisualInspection = charCount < LOW_TEXT_SCAN_THRESHOLD;
    if (needsOcrOrVisualInspection) {
      flaggedScanPages.push(i + 1);
    }

    pages.push({
      pageNumber: i + 1,
      widthPt: Math.round(width * 100) / 100,
      heightPt: Math.round(height * 100) / 100,
      rotation,
      cropBox: {
        x: Math.round(cropBox.x * 100) / 100,
        y: Math.round(cropBox.y * 100) / 100,
        width: Math.round(cropBox.width * 100) / 100,
        height: Math.round(cropBox.height * 100) / 100,
      },
      text: rawText,
      charCount,
      needsOcrOrVisualInspection,
    });
  }

  return {
    pageCount,
    isSigned,
    hasUnsupportedForms,
    flaggedScanPages,
    fields,
    pages,
  };
}

export function buildPageIndexRecord(params: {
  ownerId: string;
  artifactId: string;
  version: number;
  inspected: InspectedPdfResult;
}): PdfPageIndexRecord {
  return {
    ownerId: params.ownerId,
    artifactId: params.artifactId,
    version: params.version,
    parserVersion: PDF_PARSER_VERSION,
    pageCount: params.inspected.pageCount,
    isSigned: params.inspected.isSigned,
    hasUnsupportedForms: params.inspected.hasUnsupportedForms,
    fields: params.inspected.fields,
    pages: params.inspected.pages,
    createdAt: new Date().toISOString(),
  };
}
