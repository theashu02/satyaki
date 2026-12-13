import type { PdfRepository, PdfStorageAdapter } from "@satyaki/db/pdf";
import type { PdfRenderer } from "../../common/types/rendering.js";

export interface UploadInspectInputPayload {
  artifactId: string;
  title: string;
  quarantineFileKey: string;
  originalFilename: string;
}

export interface PdfWorkerOptions {
  repo: PdfRepository;
  storage: PdfStorageAdapter;
  renderer: PdfRenderer;
  concurrency?: number;
  leaseMs?: number;
  heartbeatMs?: number;
  pollIntervalMs?: number;
  graceCleanupMs?: number;
  renderTimeoutMs?: number;
}

export interface PdfJobHandlerContext {
  repo: PdfRepository;
  storage: PdfStorageAdapter;
  renderer: PdfRenderer;
  renderTimeoutMs: number;
}

