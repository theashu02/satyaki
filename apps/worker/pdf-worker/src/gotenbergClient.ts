import type { PdfErrorCode } from "@satyaki/types";
import type { BundledHtmlAsset } from "./htmlBuilder.js";

export interface RenderHtmlRequest {
  html: string;
  assets: readonly BundledHtmlAsset[];
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface PdfRenderer {
  renderHtmlToPdf(request: RenderHtmlRequest): Promise<Uint8Array>;
}

export class PdfRenderError extends Error {
  readonly code: PdfErrorCode;
  readonly retryable: boolean;

  constructor(code: PdfErrorCode, message: string, retryable: boolean) {
    super(message);
    this.name = "PdfRenderError";
    this.code = code;
    this.retryable = retryable;
  }
}

export class GotenbergRenderer implements PdfRenderer {
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;

  constructor(options?: { baseUrl?: string; defaultTimeoutMs?: number }) {
    this.baseUrl = (
      options?.baseUrl ??
      process.env.GOTENBERG_URL ??
      "http://127.0.0.1:3005"
    ).replace(/\/+$/, "");
    this.defaultTimeoutMs = options?.defaultTimeoutMs ?? 30_000;
  }

  async renderHtmlToPdf(request: RenderHtmlRequest): Promise<Uint8Array> {
    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal = request.signal
      ? AbortSignal.any([request.signal, timeoutSignal])
      : timeoutSignal;

    const form = new FormData();
    form.append(
      "files",
      new Blob([request.html], { type: "text/html; charset=utf-8" }),
      "index.html",
    );

    for (const asset of request.assets) {
      const copy = new Uint8Array(asset.bytes.byteLength);
      copy.set(asset.bytes);
      form.append(
        "files",
        new Blob([copy], { type: asset.contentType }),
        asset.filename,
      );
    }

    form.append("preferCssPageSize", "true");
    form.append("printBackground", "true");

    try {
      const response = await fetch(
        `${this.baseUrl}/forms/chromium/convert/html`,
        {
          method: "POST",
          body: form,
          signal: combinedSignal,
        },
      );

      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500;
        const code: PdfErrorCode =
          response.status === 504 || response.status === 408
            ? "RENDER_TIMEOUT"
            : "RENDER_FAILED";
        throw new PdfRenderError(
          code,
          `PDF renderer returned HTTP ${response.status}.`,
          retryable,
        );
      }

      const arrayBuffer = await response.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      if (bytes.byteLength < 8) {
        throw new PdfRenderError(
          "RENDER_FAILED",
          "PDF renderer returned an empty document.",
          true,
        );
      }
      return bytes;
    } catch (error) {
      if (error instanceof PdfRenderError) {
        throw error;
      }
      const isTimeout =
        timeoutSignal.aborted ||
        (error instanceof DOMException && error.name === "TimeoutError");
      if (isTimeout) {
        throw new PdfRenderError(
          "RENDER_TIMEOUT",
          `PDF rendering timed out after ${timeoutMs}ms.`,
          true,
        );
      }
      if (request.signal?.aborted) {
        throw new PdfRenderError(
          "TRANSIENT_ERROR",
          "PDF rendering was aborted.",
          true,
        );
      }
      throw new PdfRenderError(
        "TRANSIENT_ERROR",
        `Unable to reach PDF renderer service.`,
        true,
      );
    }
  }
}
