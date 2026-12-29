import path from "node:path";
import type { DocumentTags, PageIndexClient } from "@pageindex/sdk";
import { createDocumentStorageFromEnv, type DocumentStorageAdapter } from "@satyaki/db/documents";
import { createPageIndexClient } from "./client.js";
import {
  isMissingFolderError,
  normalizeKnowledgeBaseUserId,
  recordUserDocument,
  resetCachedUserFolderId,
  resolveUserFolderId,
  type CachedOutline,
} from "./user-scope.js";

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain",
};

export interface DocumentJobData {
  storageKey: string;
  fileName: string;
  userId?: string;
  chatId?: string;
  folderId?: string;
  collectionId?: string;
  metadata?: DocumentTags;
  indexingMode?: "outline" | "search-only";
  index?: boolean;
  outlineStructure?: "flat" | "hierarchical";
  tier?: "lite" | "standard" | "pro";
  wait?: boolean;
  waitTimeoutMs?: number;
}

export interface DocumentProcessResult {
  docId: string;
  name: string;
  status: string;
  userId?: string;
  folderId?: string;
  duplicate?: boolean;
  pageNum?: number;
  outlineReady?: boolean;
}

function toDocumentBlob(bytes: Uint8Array, type: string): Blob {
  const view: Uint8Array<ArrayBuffer> =
    bytes.buffer instanceof ArrayBuffer
      ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : new Uint8Array(bytes);
  return new Blob([view], { type });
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
  const mimeType = MIME_BY_EXTENSION[ext];
  if (!mimeType) {
    throw new Error(
      `Unsupported document type "${ext || "unknown"}". Only .pdf and .txt are supported.`,
    );
  }

  const userId = data.userId ? normalizeKnowledgeBaseUserId(data.userId) : undefined;
  if (!userId && !data.folderId && !data.collectionId) {
    throw new Error("Document processing requires a userId, folderId, or collectionId.");
  }

  const storage = options?.storage ?? createDocumentStorageFromEnv();
  const ownsClient = !options?.client;
  const client = options?.client ?? createPageIndexClient();

  try {
    const [bytes, initialFolderId] = await Promise.all([
      storage.getBytes(data.storageKey),
      data.folderId
        ? Promise.resolve(data.folderId)
        : userId && !data.collectionId
          ? resolveUserFolderId(userId, client)
          : Promise.resolve(undefined),
    ]);

    const payload = toDocumentBlob(bytes, mimeType);
    const shouldIndex =
      data.indexingMode !== undefined ? data.indexingMode === "outline" : data.index !== false;
    const outlineStructure = data.outlineStructure ?? "flat";
    const tier = data.tier ?? "standard";

    const submit = (targetFolderId?: string) =>
      client.api.submitDocument(payload, data.fileName, {
        folderId: targetFolderId,
        collectionId: data.collectionId,
        ...(data.metadata && { metadata: data.metadata }),
        index: shouldIndex,
        ...(shouldIndex && { outlineStructure, tier }),
        signal: options?.signal,
      });

    let folderId = initialFolderId;
    let submitted;
    try {
      submitted = await submit(folderId);
    } catch (error) {
      if (data.folderId || !userId || !isMissingFolderError(error)) throw error;
      await resetCachedUserFolderId(userId);
      folderId = await resolveUserFolderId(userId, client);
      submitted = await submit(folderId);
    }

    if (data.wait === false) {
      return {
        docId: submitted.doc_id,
        name: submitted.name ?? data.fileName,
        status: submitted.status ?? "queued",
        userId,
        folderId,
        duplicate: submitted.duplicate,
      };
    }

    const processed = await client.api.waitDocument(submitted.doc_id, {
      timeout: data.waitTimeoutMs,
      signal: options?.signal,
    });

    const outlineRes = shouldIndex
      ? await client.api
          .waitOutline(processed.id, outlineStructure, {
            tier,
            format: "text",
            timeout: data.waitTimeoutMs,
            signal: options?.signal,
          })
          .catch(() => null)
      : null;

    const cachedOutline: CachedOutline | undefined = outlineRes?.result?.outline
      ? {
          outline: outlineRes.result.outline,
          pages: outlineRes.result.pages ?? processed.pageNum,
          indexStatus: outlineRes.index_status ?? "completed",
        }
      : undefined;

    const outlineReady = Boolean(cachedOutline);
    if (folderId && userId) {
      await recordUserDocument(
        {
          docId: processed.id,
          userId,
          folderId,
          name: processed.name,
          storageKey: data.storageKey,
          chatId: data.chatId,
          status: processed.status,
          pageNum: processed.pageNum,
          outlineReady,
          indexedAt: new Date().toISOString(),
        },
        cachedOutline,
      );
    }

    return {
      docId: processed.id,
      name: processed.name,
      status: processed.status,
      userId,
      folderId,
      duplicate: submitted.duplicate,
      pageNum: processed.pageNum,
      outlineReady,
    };
  } finally {
    if (ownsClient) {
      await client.close().catch(() => {});
    }
  }
}
