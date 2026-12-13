import {
  hasPdfMagicHeader,
  PDF_LIMITS,
  type Block,
  type PdfErrorCode,
} from "@satyaki/types";
import { extractText, getDocumentProxy, renderPageAsImage } from "unpdf";
import { normalizeRenderableBlocks } from "../html-generation/html-builder.js";

export { hasPdfMagicHeader };

export interface PdfVerificationResult {
  pageCount: number;
  pagesText: string[];
  totalChars: number;
}

export class PdfVerificationError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = "PdfVerificationError";
    this.code = code;
  }
}

function stripInlineFormatting(text: string): string {
  return text.replace(/\*\*([^*\n]+)\*\*/g, "$1");
}

function normalizeSearchableText(text: string): string {
  return stripInlineFormatting(text).replace(/\s+/g, " ").trim().toLowerCase();
}

function compactComparableText(text: string): string {
  return normalizeSearchableText(text).replace(/[\s*_`~-]+/g, "");
}

function extractExpectedSnippets(
  title: string,
  blocks: readonly Block[],
): string[] {
  const candidates: string[] = [];
  const pushSnippet = (text: string) => {
    const clean = normalizeSearchableText(text);
    if (clean.length >= 3) {
      candidates.push(clean.slice(0, 48));
    }
  };

  pushSnippet(title);

  for (const block of blocks) {
    if (candidates.length >= 12) break;
    switch (block.kind) {
      case "heading":
        pushSnippet(block.text);
        break;
      case "paragraph":
        pushSnippet(block.text.slice(0, 64));
        break;
      case "list":
        if (block.items[0]) pushSnippet(block.items[0]);
        break;
      case "table":
        if (block.columns[0]) pushSnippet(block.columns[0]);
        if (block.rows[0]?.[0]) pushSnippet(block.rows[0][0]);
        break;
      case "pageBreak":
        break;
    }
  }

  return candidates;
}

/*
 * Independently reopens a rendered PDF with unpdf/PDF.js and verifies:
 * - valid PDF header and byte limits
 * - parseability and page limits (1..PDF_LIMITS.maxPages)
 * - structural page breaks are honored while naturally allowing multi-page
 *   content overflow (e.g. a 2-page resume or multi-page table)
 * - expected text snippets appear in extracted text
 */
export async function verifyRenderedPdf(params: {
  pdfBytes: Uint8Array;
  title: string;
  blocks: readonly Block[];
  expectedPageCount?: number;
}): Promise<PdfVerificationResult> {
  const { pdfBytes, title, blocks, expectedPageCount } = params;

  if (!hasPdfMagicHeader(pdfBytes)) {
    throw new PdfVerificationError(
      "VERIFICATION_FAILED",
      "Rendered output is not a valid PDF binary.",
    );
  }

  if (pdfBytes.byteLength > PDF_LIMITS.maxUploadBytes) {
    throw new PdfVerificationError(
      "FILE_TOO_LARGE",
      `Rendered PDF exceeds maximum allowed size (${PDF_LIMITS.maxUploadBytes} bytes).`,
    );
  }

  const normalizedBlocks = normalizeRenderableBlocks(blocks);
  const interiorBreaks = normalizedBlocks.filter(
    (b) => b.kind === "pageBreak",
  ).length;
  const minRequiredPages = interiorBreaks + 1;

  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdf = await getDocumentProxy(new Uint8Array(pdfBytes));
    const pageCount = pdf.numPages;

    if (pageCount < 1) {
      throw new PdfVerificationError(
        "VERIFICATION_FAILED",
        "Rendered PDF contains zero pages.",
      );
    }

    if (pageCount > PDF_LIMITS.maxPages) {
      throw new PdfVerificationError(
        "PAGE_LIMIT_EXCEEDED",
        `Rendered PDF has ${pageCount} pages, exceeding limit of ${PDF_LIMITS.maxPages}.`,
      );
    }

    const requiredFloor =
      expectedPageCount !== undefined
        ? Math.min(expectedPageCount, minRequiredPages)
        : minRequiredPages;

    if (pageCount < requiredFloor) {
      throw new PdfVerificationError(
        "VERIFICATION_FAILED",
        `Rendered PDF has ${pageCount} page(s), fewer than required ${requiredFloor} page(s) from explicit page breaks.`,
      );
    }

    const extracted = await extractText(pdf, { mergePages: false });
    const pagesText = Array.isArray(extracted.text)
      ? extracted.text
      : [String(extracted.text ?? "")];

    const normalizedFull = normalizeSearchableText(pagesText.join(" "));
    const compactFull = compactComparableText(pagesText.join(" "));
    if (normalizedFull.length === 0) {
      throw new PdfVerificationError(
        "VERIFICATION_FAILED",
        "Rendered PDF has no readable extracted text.",
      );
    }

    const expectedSnippets = extractExpectedSnippets(title, normalizedBlocks);
    for (const snippet of expectedSnippets) {
      const probe = snippet.slice(0, Math.min(24, snippet.length)).trim();
      const compactProbe = compactComparableText(probe);
      if (
        probe.length >= 3 &&
        !normalizedFull.includes(probe) &&
        !(compactProbe.length >= 3 && compactFull.includes(compactProbe))
      ) {
        throw new PdfVerificationError(
          "VERIFICATION_FAILED",
          `Rendered PDF is missing expected text "${probe}".`,
        );
      }
    }

    return {
      pageCount,
      pagesText,
      totalChars: normalizedFull.length,
    };
  } catch (error) {
    if (error instanceof PdfVerificationError) {
      throw error;
    }
    throw new PdfVerificationError(
      "VERIFICATION_FAILED",
      "Failed to reopen rendered PDF for independent verification.",
    );
  } finally {
    const closable = pdf as {
      destroy?: () => Promise<void>;
      cleanup?: () => Promise<void>;
    } | null;
    if (closable?.destroy) {
      await closable.destroy();
    } else if (closable?.cleanup) {
      await closable.cleanup();
    }
  }
}

export interface RenderedPageVisualStats {
  pageNumber: number;
  width: number;
  height: number;
  nonWhiteRatio: number;
  edgeInkRatio: number;
  pngBytes: Uint8Array;
}

/**
 * Renders representative PDF pages to PNG images via PDF.js + @napi-rs/canvas
 * so visual regression tests verify real pixels (blank pages, edge clipping,
 * long tables, and non-Latin font glyphs) rather than text extraction alone.
 */
export async function renderPagesForVisualCheck(
  pdfBytes: Uint8Array,
  pageNumbers: readonly number[],
): Promise<RenderedPageVisualStats[]> {
  const canvasMod = await import("@napi-rs/canvas");
  const results: RenderedPageVisualStats[] = [];

  for (const pageNumber of pageNumbers) {
    const imgBuffer = await renderPageAsImage(
      new Uint8Array(pdfBytes),
      pageNumber,
      {
        canvasImport: () => Promise.resolve(canvasMod),
        scale: 1.25,
      },
    );
    const pngBytes = new Uint8Array(imgBuffer);
    const img = await canvasMod.loadImage(Buffer.from(pngBytes));
    const width = img.width;
    const height = img.height;
    const canvas = canvasMod.createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height).data;

    let nonWhite = 0;
    let edgeInk = 0;
    let edgeTotal = 0;
    const totalPixels = width * height;
    const edgeMargin = Math.max(4, Math.floor(Math.min(width, height) * 0.015));

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const r = pixels[idx] ?? 255;
        const g = pixels[idx + 1] ?? 255;
        const b = pixels[idx + 2] ?? 255;
        const isInk = r < 245 || g < 245 || b < 245;
        if (isInk) nonWhite += 1;

        const isEdge =
          x < edgeMargin ||
          x >= width - edgeMargin ||
          y < edgeMargin ||
          y >= height - edgeMargin;
        if (isEdge) {
          edgeTotal += 1;
          if (isInk) edgeInk += 1;
        }
      }
    }

    results.push({
      pageNumber,
      width,
      height,
      nonWhiteRatio: totalPixels > 0 ? nonWhite / totalPixels : 0,
      edgeInkRatio: edgeTotal > 0 ? edgeInk / edgeTotal : 0,
      pngBytes,
    });
  }

  return results;
}
