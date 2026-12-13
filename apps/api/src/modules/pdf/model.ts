import type {
  PdfJobPublicStatus,
  PdfJobRecord,
} from "@satyaki/types";
import type { PdfRepository, PdfStorageAdapter } from "@satyaki/db/pdf";

export interface PdfRoutesDeps {
  repo: PdfRepository;
  storage: PdfStorageAdapter;
  sessionSecret?: string | null;
}

export const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

export function sanitizeFilenameForHeader(title: string, version: number): string {
  const base = title
    .replace(/[^\w\s.-]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "document"}-v${version}.pdf`;
}

export function toPublicJobStatus(job: PdfJobRecord): PdfJobPublicStatus {
  return {
    jobId: job.id,
    operation: job.operation,
    state: job.state,
    artifactId: job.result?.artifactId ?? job.target?.artifactId ?? null,
    version: job.result?.version ?? null,
    title: job.result?.title ?? null,
    mode: job.result?.mode ?? null,
    pageCount: job.result?.pageCount ?? null,
    ...(job.result?.unchanged !== undefined
      ? { unchanged: job.result.unchanged }
      : {}),
    ...(job.result?.isSigned !== undefined
      ? { isSigned: job.result.isSigned }
      : {}),
    ...(job.result?.hasUnsupportedForms !== undefined
      ? { hasUnsupportedForms: job.result.hasUnsupportedForms }
      : {}),
    ...(job.result?.flaggedScanPages !== undefined
      ? { flaggedScanPages: job.result.flaggedScanPages }
      : {}),
    errorCode: job.errorCode,
    errorMessage: job.errorMessage,
    updatedAt: job.updatedAt,
  };
}

export function parseByteRange(
  rangeHeader: string,
  totalSize: number,
): { start: number; end: number } | "invalid" | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return "invalid";
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return "invalid";

  if (!rawStart && rawEnd) {
    const suffixLength = Number(rawEnd);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) return "invalid";
    const start = Math.max(0, totalSize - suffixLength);
    return { start, end: Math.max(start, totalSize - 1) };
  }

  const start = Number(rawStart);
  const end = rawEnd ? Number(rawEnd) : totalSize - 1;
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return "invalid";
  }

  return { start, end: Math.min(end, totalSize - 1) };
}
