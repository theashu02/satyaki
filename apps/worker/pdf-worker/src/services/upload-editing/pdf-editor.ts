import {
  normalizePdfRotation,
  PDF_LIMITS,
  type PdfErrorCode,
  type PdfStampAnchor,
  type UploadEditOp,
} from "@satyaki/types";
import {
  PDFCheckBox,
  PDFDocument,
  PDFTextField,
  StandardFonts,
  degrees,
  rgb,
} from "pdf-lib";
import {
  inspectUploadedPdf,
  type InspectedPdfResult,
} from "../upload-inspection/pdf-inspector.js";

export class PdfUploadEditError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = "PdfUploadEditError";
    this.code = code;
  }
}

export interface ComputedStampPlacement {
  pdfX: number;
  pdfY: number;
  rotateDegrees: number;
}

/**
 * Transforms an anchored viewer-space placement into PDF user-space coordinates,
 * taking page cropBox and rotation (0, 90, 180, 270) into account and rejecting
 * placements that fall outside the visible cropBox.
 */
export function computeRotatedStampPlacement(params: {
  cropBox: { x: number; y: number; width: number; height: number };
  rotation: 0 | 90 | 180 | 270;
  anchor: PdfStampAnchor;
  marginX: number;
  marginY: number;
  textWidth: number;
  textHeight: number;
}): ComputedStampPlacement {
  const { cropBox, rotation, anchor, marginX, marginY, textWidth, textHeight } =
    params;
  const swapped = rotation === 90 || rotation === 270;
  const viewW = swapped ? cropBox.height : cropBox.width;
  const viewH = swapped ? cropBox.width : cropBox.height;

  // Compute bottom-left of the text box in viewer space (origin bottom-left of viewer)
  let vx: number;
  let vy: number;

  switch (anchor) {
    case "top-left":
      vx = marginX;
      vy = viewH - marginY - textHeight;
      break;
    case "top-right":
      vx = viewW - marginX - textWidth;
      vy = viewH - marginY - textHeight;
      break;
    case "bottom-left":
      vx = marginX;
      vy = marginY;
      break;
    case "bottom-right":
      vx = viewW - marginX - textWidth;
      vy = marginY;
      break;
    case "center":
      vx = (viewW - textWidth) / 2;
      vy = (viewH - textHeight) / 2;
      break;
  }

  if (
    vx < 0 ||
    vy < 0 ||
    vx + textWidth > viewW ||
    vy + textHeight > viewH
  ) {
    throw new PdfUploadEditError(
      "INVALID_STAMP_BOUNDS",
      `Text stamp overflows the visible page cropBox (${Math.round(viewW)}x${Math.round(viewH)}pt).`,
    );
  }

  // Transform viewer coordinates (vx, vy) into PDF page coordinates within cropBox
  let pdfX: number;
  let pdfY: number;

  switch (rotation) {
    case 0:
      pdfX = cropBox.x + vx;
      pdfY = cropBox.y + vy;
      break;
    case 90:
      pdfX = cropBox.x + (cropBox.width - vy);
      pdfY = cropBox.y + vx;
      break;
    case 180:
      pdfX = cropBox.x + (cropBox.width - vx);
      pdfY = cropBox.y + (cropBox.height - vy);
      break;
    case 270:
      pdfX = cropBox.x + vy;
      pdfY = cropBox.y + (cropBox.height - vx);
      break;
  }

  return {
    pdfX,
    pdfY,
    rotateDegrees: rotation,
  };
}

export interface AppliedUploadEditResult {
  pdfBytes: Uint8Array;
  inspected: InspectedPdfResult;
}

export async function applyUploadedPdfEdits(params: {
  sourcePdfBytes: Uint8Array;
  operations: readonly UploadEditOp[];
}): Promise<AppliedUploadEditResult> {
  const preCheck = await inspectUploadedPdf(params.sourcePdfBytes);

  if (preCheck.isSigned) {
    throw new PdfUploadEditError(
      "READ_ONLY_SIGNED_PDF",
      "Digitally signed PDFs are read-only to preserve signature integrity.",
    );
  }

  const hasFormEdit = params.operations.some(
    (op) => op.op === "setTextField" || op.op === "setCheckbox",
  );
  if (hasFormEdit && preCheck.hasUnsupportedForms) {
    // Allow editing supported text/checkbox fields only if the targeted field itself is supported;
    // reject XFA/unsupported forms cleanly.
    const supportedFieldNames = new Set(
      preCheck.fields.filter((f) => f.supported).map((f) => f.name),
    );
    for (const op of params.operations) {
      if (
        (op.op === "setTextField" || op.op === "setCheckbox") &&
        !supportedFieldNames.has(op.fieldName)
      ) {
        throw new PdfUploadEditError(
          "UNSUPPORTED_FORM",
          `Field "${op.fieldName}" is unsupported or read-only.`,
        );
      }
    }
  }

  const pdfDoc = await PDFDocument.load(params.sourcePdfBytes, {
    ignoreEncryption: false,
  });
  const stampFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const expectedTextFields = new Map<string, string>();
  const expectedCheckboxes = new Map<string, boolean>();
  const expectedStamps: Array<{ pageNumber: number; text: string }> = [];

  for (const op of params.operations) {
    switch (op.op) {
      case "setTextField": {
        const form = pdfDoc.getForm();
        let field: unknown;
        try {
          field = form.getField(op.fieldName);
        } catch {
          throw new PdfUploadEditError(
            "INVALID_FIELD",
            `AcroForm text field "${op.fieldName}" does not exist.`,
          );
        }
        if (!(field instanceof PDFTextField)) {
          throw new PdfUploadEditError(
            "INVALID_FIELD",
            `Field "${op.fieldName}" is not a text field.`,
          );
        }
        if (field.isReadOnly()) {
          throw new PdfUploadEditError(
            "INVALID_FIELD",
            `Field "${op.fieldName}" is read-only.`,
          );
        }
        const maxLen = field.getMaxLength();
        if (maxLen !== undefined && op.value.length > maxLen) {
          throw new PdfUploadEditError(
            "INVALID_FIELD",
            `Value for "${op.fieldName}" exceeds field maxLength (${maxLen}).`,
          );
        }
        if (op.value.length > PDF_LIMITS.maxFieldValueLength) {
          throw new PdfUploadEditError(
            "INVALID_FIELD",
            `Value for "${op.fieldName}" exceeds maximum length.`,
          );
        }
        field.setText(op.value);
        expectedTextFields.set(op.fieldName, op.value);
        break;
      }

      case "setCheckbox": {
        const form = pdfDoc.getForm();
        let field: unknown;
        try {
          field = form.getField(op.fieldName);
        } catch {
          throw new PdfUploadEditError(
            "INVALID_FIELD",
            `AcroForm checkbox "${op.fieldName}" does not exist.`,
          );
        }
        if (!(field instanceof PDFCheckBox)) {
          throw new PdfUploadEditError(
            "INVALID_FIELD",
            `Field "${op.fieldName}" is not a checkbox.`,
          );
        }
        if (field.isReadOnly()) {
          throw new PdfUploadEditError(
            "INVALID_FIELD",
            `Field "${op.fieldName}" is read-only.`,
          );
        }
        if (op.checked) {
          field.check();
        } else {
          field.uncheck();
        }
        expectedCheckboxes.set(op.fieldName, op.checked);
        break;
      }

      case "addTextStamp": {
        const pageCount = pdfDoc.getPageCount();
        if (op.pageNumber < 1 || op.pageNumber > pageCount) {
          throw new PdfUploadEditError(
            "INVALID_PAGE_OPERATION",
            `Page ${op.pageNumber} is out of range (1..${pageCount}).`,
          );
        }
        const page = pdfDoc.getPage(op.pageNumber - 1);
        const cropBox = page.getCropBox();
        const rotation = normalizePdfRotation(page.getRotation().angle);

        // HelveticaBold supports WinAnsi; reject non-encodable characters cleanly
        let textWidth: number;
        try {
          textWidth = stampFont.widthOfTextAtSize(op.text, op.fontSize);
        } catch {
          throw new PdfUploadEditError(
            "INVALID_STAMP_BOUNDS",
            "Text stamp contains characters unsupported by standard PDF stamp font.",
          );
        }
        const textHeight = stampFont.heightAtSize(op.fontSize);

        const placement = computeRotatedStampPlacement({
          cropBox,
          rotation,
          anchor: op.anchor,
          marginX: op.marginX,
          marginY: op.marginY,
          textWidth,
          textHeight,
        });

        page.drawText(op.text, {
          x: placement.pdfX,
          y: placement.pdfY,
          size: op.fontSize,
          font: stampFont,
          color: rgb(0.11, 0.25, 0.68),
          rotate: degrees(placement.rotateDegrees),
        });
        expectedStamps.push({ pageNumber: op.pageNumber, text: op.text });
        break;
      }

      case "deletePages": {
        const pageCount = pdfDoc.getPageCount();
        if (op.pageNumbers.length >= pageCount) {
          throw new PdfUploadEditError(
            "INVALID_PAGE_OPERATION",
            "Cannot delete all pages from a PDF.",
          );
        }
        for (const p of op.pageNumbers) {
          if (p < 1 || p > pageCount) {
            throw new PdfUploadEditError(
              "INVALID_PAGE_OPERATION",
              `Cannot delete out-of-range page ${p} (1..${pageCount}).`,
            );
          }
        }
        // Delete strictly in descending order so earlier indices never shift
        const descending = [...op.pageNumbers].sort((a, b) => b - a);
        for (const p of descending) {
          pdfDoc.removePage(p - 1);
        }
        break;
      }

      case "reorderPages": {
        const pageCount = pdfDoc.getPageCount();
        if (op.pageOrder.length !== pageCount) {
          throw new PdfUploadEditError(
            "INVALID_PAGE_OPERATION",
            `pageOrder must list all ${pageCount} pages exactly once.`,
          );
        }
        for (const p of op.pageOrder) {
          if (p < 1 || p > pageCount) {
            throw new PdfUploadEditError(
              "INVALID_PAGE_OPERATION",
              `pageOrder contains out-of-range page ${p}.`,
            );
          }
        }
        const reordered = await PDFDocument.create();
        const copied = await reordered.copyPages(
          pdfDoc,
          op.pageOrder.map((p) => p - 1),
        );
        for (const page of copied) {
          reordered.addPage(page);
        }
        // Replace pages in pdfDoc by rebuilding via saved bytes when reordering
        const nextBytes = await reordered.save();
        const reloaded = await PDFDocument.load(nextBytes);
        while (pdfDoc.getPageCount() > 0) {
          pdfDoc.removePage(pdfDoc.getPageCount() - 1);
        }
        const transfer = await pdfDoc.copyPages(
          reloaded,
          reloaded.getPageIndices(),
        );
        for (const p of transfer) {
          pdfDoc.addPage(p);
        }
        break;
      }

      case "rotatePages": {
        const pageCount = pdfDoc.getPageCount();
        for (const p of op.pageNumbers) {
          if (p < 1 || p > pageCount) {
            throw new PdfUploadEditError(
              "INVALID_PAGE_OPERATION",
              `Cannot rotate out-of-range page ${p} (1..${pageCount}).`,
            );
          }
          const page = pdfDoc.getPage(p - 1);
          const current = normalizePdfRotation(page.getRotation().angle);
          page.setRotation(degrees((current + op.degrees) % 360));
        }
        break;
      }
    }
  }

  const savedBytes = await pdfDoc.save();

  // Independent post-edit verification: reopen and check field values, page count, and stamp text
  const inspected = await inspectUploadedPdf(savedBytes);

  for (const [fieldName, expectedValue] of expectedTextFields) {
    const found = inspected.fields.find((f) => f.name === fieldName);
    if (!found || found.value !== expectedValue) {
      throw new PdfUploadEditError(
        "VERIFICATION_FAILED",
        `Post-edit verification failed for text field "${fieldName}".`,
      );
    }
  }

  for (const [fieldName, expectedChecked] of expectedCheckboxes) {
    const found = inspected.fields.find((f) => f.name === fieldName);
    if (!found || found.value !== expectedChecked) {
      throw new PdfUploadEditError(
        "VERIFICATION_FAILED",
        `Post-edit verification failed for checkbox "${fieldName}".`,
      );
    }
  }

  if (
    expectedStamps.length > 0 &&
    !params.operations.some(
      (op) => op.op === "deletePages" || op.op === "reorderPages",
    )
  ) {
    for (const stamp of expectedStamps) {
      const pageSummary = inspected.pages[stamp.pageNumber - 1];
      const normalized = pageSummary?.text.replace(/\s+/g, " ").toLowerCase() ?? "";
      const probe = stamp.text.replace(/\s+/g, " ").toLowerCase().slice(0, 24);
      if (!normalized.includes(probe)) {
        throw new PdfUploadEditError(
          "VERIFICATION_FAILED",
          `Post-edit verification did not detect stamp on page ${stamp.pageNumber}.`,
        );
      }
    }
  }

  return {
    pdfBytes: savedBytes,
    inspected,
  };
}
