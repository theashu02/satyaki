export interface BundledHtmlAsset {
  filename: string;
  bytes: Uint8Array;
  contentType: string;
}

export interface BuiltHtmlDocument {
  html: string;
  assets: BundledHtmlAsset[];
}

export interface RenderHtmlRequest {
  html: string;
  assets: readonly BundledHtmlAsset[];
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface PdfRenderer {
  renderHtmlToPdf(request: RenderHtmlRequest): Promise<Uint8Array>;
}
