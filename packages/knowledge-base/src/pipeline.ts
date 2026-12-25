import path from "node:path";
import type { DocumentTags, PageIndexClient } from "@pageindex/sdk";
import {
  createDocumentStorageFromEnv,
  type DocumentStorageAdapter,
} from "@satyaki/db/documents";
import { createPageIndexClient } from "./client.js";

const SUPPORTED_EXTENSIONS = new Set([".pdf", ".txt"]);

export interface DocumentJobData {
  storageKey: string;
  fileName: string;
  folderId?: string;
  collectionId?: string;
  metadata?: DocumentTags;
  wait?: boolean;
  waitTimeoutMs?: number;
}

export interface DocumentProcessResult {
  docId: string;
  name: string;
  status: string;
  duplicate?: boolean;
  pageNum?: number;
}

export async function processDocument(
  data: DocumentJobData,
  options?: {
    client?: PageIndexClient;
    storage?: DocumentStorageAdapter;
    signal?: AbortSignal;
  },
): Promise<DocumentProcessResult> {
  const ext = path.extname(data.fileName).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported document type "${ext || "unknown"}". Only .pdf and .txt are supported.`,
    );
  }

  const storage = options?.storage ?? createDocumentStorageFromEnv();
  const bytes = await storage.getBytes(data.storageKey);
  // Zero-copy view when backed by a standard ArrayBuffer so PageIndex SDK takes its Blob fast-path.
  const view: Uint8Array<ArrayBuffer> =
    bytes.buffer instanceof ArrayBuffer
      ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : new Uint8Array(bytes);
  const payload = new Blob([view], { type: "application/octet-stream" });

  const ownsClient = !options?.client;
  const client =
    options?.client ??
    createPageIndexClient(
      data.folderId ? { folderScope: data.folderId } : undefined,
    );

  try {
    const submitted = await client.api.submitDocument(payload, data.fileName, {
      folderId: data.folderId,
      collectionId: data.collectionId,
      metadata: data.metadata,
      signal: options?.signal,
    });

    if (data.wait === false) {
      return {
        docId: submitted.doc_id,
        name: submitted.name ?? data.fileName,
        status: submitted.status ?? "queued",
        duplicate: submitted.duplicate,
      };
    }

    const processed = await client.api.waitDocument(submitted.doc_id, {
      timeout: data.waitTimeoutMs,
      signal: options?.signal,
    });

    return {
      docId: processed.id,
      name: processed.name,
      status: processed.status,
      duplicate: submitted.duplicate,
      pageNum: processed.pageNum,
    };
  } finally {
    if (ownsClient) {
      await client.close().catch(() => {});
    }
  }
}
