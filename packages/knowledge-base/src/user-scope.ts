import { RedisClient } from "bun";
import { PageIndexError, type DocumentItem, type PageIndexClient } from "@pageindex/sdk";
import { createTtlCache } from "./cache.js";
import { createPageIndexClient } from "./client.js";
import { detectImageMimeType, type RetrievedPageImage } from "./search.js";

const USER_FOLDER_PREFIX = "kb-user-";
const CLIENT_IDLE_TIMEOUT_MS = 5 * 60_000;
const DOC_LIST_CACHE_TTL_MS = 15_000;
const PAGE_IMAGE_CACHE_TTL_MS = 10 * 60_000;
const OUTLINE_CACHE_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const VALKEY_FOLDER_KEY_PREFIX = "kb:user:folder:";
const VALKEY_USER_DOCS_KEY_PREFIX = "kb:user:docs:";
const VALKEY_OUTLINE_KEY_PREFIX = "kb:doc:outline:";

export interface UserDocumentRecord {
  docId: string;
  userId: string;
  folderId: string;
  name: string;
  storageKey?: string;
  chatId?: string;
  status: string;
  pageNum?: number;
  outlineReady?: boolean;
  indexedAt: string;
}

export interface CachedOutline {
  outline: string;
  pages?: number;
  indexStatus?: string;
}

export interface DocumentPageImage {
  bytes: Uint8Array;
  mimeType: RetrievedPageImage["mimeType"];
}

export interface GetUserDocumentPageImageParams {
  userId?: string;
  folderId?: string;
  docId: string;
  page: number;
  client?: PageIndexClient;
  signal?: AbortSignal;
}

const folderIdByUser = new Map<string, string>();
const inFlightFolderResolution = new Map<string, Promise<string>>();
const pooledClientsByScope = new Map<string, PageIndexClient>();
const outlineCacheByDocId = createTtlCache<CachedOutline>(200);
const folderDocsCache = createTtlCache<DocumentItem[]>(64);
const pageImageCache = createTtlCache<DocumentPageImage>(64);

let sharedValkey: RedisClient | null | undefined;

function getOptionalValkey(): RedisClient | null {
  if (sharedValkey !== undefined) return sharedValkey;
  const url = Bun.env.VALKEY_URL?.trim();
  if (!url || Bun.env.NODE_ENV === "test") {
    sharedValkey = null;
    return null;
  }
  try {
    sharedValkey = new RedisClient(url);
    return sharedValkey;
  } catch {
    sharedValkey = null;
    return null;
  }
}

export function normalizeKnowledgeBaseUserId(userId: string): string {
  const cleaned = userId.trim().replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!cleaned) {
    throw new Error("A non-empty userId is required for knowledge-base scoping.");
  }
  return cleaned;
}

export function getUserFolderName(userId: string): string {
  return `${USER_FOLDER_PREFIX}${normalizeKnowledgeBaseUserId(userId)}`;
}

export function isMissingFolderError(error: unknown): boolean {
  if (error instanceof PageIndexError) return error.statusCode === 404;
  return /folder not found/i.test(error instanceof Error ? error.message : String(error));
}

export function getPooledPageIndexClient(folderScope?: string): PageIndexClient {
  const key = folderScope ? `folder:${folderScope}` : "root";
  const existing = pooledClientsByScope.get(key);
  if (existing) return existing;

  const client = createPageIndexClient({
    ...(folderScope ? { folderScope } : {}),
    idleTimeout: CLIENT_IDLE_TIMEOUT_MS,
  });
  pooledClientsByScope.set(key, client);
  return client;
}

export async function closePooledPageIndexClients(): Promise<void> {
  const clients = [...pooledClientsByScope.values()];
  pooledClientsByScope.clear();
  if (sharedValkey) {
    sharedValkey.close();
    sharedValkey = undefined;
  }
  await Promise.allSettled(clients.map((client) => client.close()));
}

export async function resolveUserFolderId(
  userId: string,
  client?: PageIndexClient,
): Promise<string> {
  const normalizedUserId = normalizeKnowledgeBaseUserId(userId);
  const cached = folderIdByUser.get(normalizedUserId);
  if (cached) return cached;

  const existingPromise = inFlightFolderResolution.get(normalizedUserId);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    const valkey = getOptionalValkey();
    const valkeyKey = `${VALKEY_FOLDER_KEY_PREFIX}${normalizedUserId}`;

    if (valkey) {
      try {
        const storedFolderId = await valkey.get(valkeyKey);
        if (storedFolderId) {
          folderIdByUser.set(normalizedUserId, storedFolderId);
          return storedFolderId;
        }
      } catch {
        // Ignore transient cache failures and resolve from PageIndex directly.
      }
    }

    const activeClient = client ?? getPooledPageIndexClient();
    const folderName = getUserFolderName(normalizedUserId);
    const { folders } = await activeClient.api.listFolders({ parentFolderId: "root" });
    const existingFolder = folders.find(
      (folder) => folder.name.toLowerCase() === folderName.toLowerCase(),
    );

    const folderId = existingFolder
      ? existingFolder.id
      : (
          await activeClient.api.createFolder({
            name: folderName,
            description: `Knowledge base documents for user ${normalizedUserId}`,
          })
        ).folder.id;

    folderIdByUser.set(normalizedUserId, folderId);
    if (valkey) {
      await valkey.set(valkeyKey, folderId).catch(() => {});
    }
    return folderId;
  })().finally(() => {
    inFlightFolderResolution.delete(normalizedUserId);
  });

  inFlightFolderResolution.set(normalizedUserId, promise);
  return promise;
}

export function invalidateUserFolderCache(userId?: string, folderId?: string): void {
  if (userId) {
    const normalized = normalizeKnowledgeBaseUserId(userId);
    const cachedFolder = folderIdByUser.get(normalized);
    if (cachedFolder) {
      folderDocsCache.delete(cachedFolder);
    }
  }
  if (folderId) {
    folderDocsCache.delete(folderId);
  }
}

export async function resetCachedUserFolderId(userId: string): Promise<void> {
  const normalized = normalizeKnowledgeBaseUserId(userId);
  const cachedFolder = folderIdByUser.get(normalized);
  folderIdByUser.delete(normalized);
  if (cachedFolder) {
    folderDocsCache.delete(cachedFolder);
    const pooled = pooledClientsByScope.get(`folder:${cachedFolder}`);
    if (pooled) {
      pooledClientsByScope.delete(`folder:${cachedFolder}`);
      await pooled.close().catch(() => {});
    }
  }
  const valkey = getOptionalValkey();
  if (valkey) {
    await valkey.del(`${VALKEY_FOLDER_KEY_PREFIX}${normalized}`).catch(() => {});
  }
}

/* Records a processed document under the userId -> docs mapping and caches its outline */
export async function recordUserDocument(
  record: UserDocumentRecord,
  outline?: CachedOutline,
): Promise<void> {
  const normalizedUserId = normalizeKnowledgeBaseUserId(record.userId);
  folderDocsCache.delete(record.folderId);

  if (outline?.outline) {
    outlineCacheByDocId.set(record.docId, outline, OUTLINE_CACHE_TTL_SECONDS * 1_000);
  }

  const valkey = getOptionalValkey();
  if (!valkey) return;

  const docsKey = `${VALKEY_USER_DOCS_KEY_PREFIX}${normalizedUserId}`;
  try {
    await valkey.hset(docsKey, record.docId, JSON.stringify(record));
    if (outline?.outline) {
      await valkey.set(
        `${VALKEY_OUTLINE_KEY_PREFIX}${record.docId}`,
        JSON.stringify(outline),
        "EX",
        OUTLINE_CACHE_TTL_SECONDS,
      );
    }
  } catch {
    // Non-fatal: PageIndex folderScope remains the source of truth.
  }
}

export async function listRecordedUserDocuments(userId: string): Promise<UserDocumentRecord[]> {
  const valkey = getOptionalValkey();
  if (!valkey) return [];

  const normalizedUserId = normalizeKnowledgeBaseUserId(userId);
  try {
    const values = await valkey.hvals(`${VALKEY_USER_DOCS_KEY_PREFIX}${normalizedUserId}`);
    const records: UserDocumentRecord[] = [];
    for (const item of values) {
      try {
        records.push(JSON.parse(item) as UserDocumentRecord);
      } catch {
        // Skip malformed entries.
      }
    }
    return records.sort((a, b) => b.indexedAt.localeCompare(a.indexedAt));
  } catch {
    return [];
  }
}

export async function listFolderDocumentsCached(
  folderId: string,
  client: PageIndexClient,
  options?: { bypassCache?: boolean; limit?: number },
): Promise<DocumentItem[]> {
  if (!options?.bypassCache) {
    const cached = folderDocsCache.get(folderId);
    if (cached) return cached;
  }

  const response = await client.api.listDocuments({
    folderId,
    limit: options?.limit ?? 50,
  });
  folderDocsCache.set(folderId, response.documents, DOC_LIST_CACHE_TTL_MS);
  return response.documents;
}

export async function getDocumentOutlineCached(
  docId: string,
  client: PageIndexClient,
  signal?: AbortSignal,
): Promise<CachedOutline | null> {
  const mem = outlineCacheByDocId.get(docId);
  if (mem) return mem;

  const valkey = getOptionalValkey();
  const valkeyKey = `${VALKEY_OUTLINE_KEY_PREFIX}${docId}`;
  if (valkey) {
    try {
      const raw = await valkey.get(valkeyKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedOutline;
        if (parsed.outline) {
          outlineCacheByDocId.set(docId, parsed, OUTLINE_CACHE_TTL_SECONDS * 1_000);
          return parsed;
        }
      }
    } catch {
      // Fall through to PageIndex REST API.
    }
  }

  try {
    const res = await client.api.getOutline(docId, { format: "text", signal });
    const text = res.result?.outline;
    if (!text) return null;

    const entry: CachedOutline = {
      outline: text,
      pages: res.result?.pages,
      indexStatus: res.index_status,
    };
    outlineCacheByDocId.set(docId, entry, OUTLINE_CACHE_TTL_SECONDS * 1_000);
    if (res.index_status === "completed" && valkey) {
      await valkey
        .set(valkeyKey, JSON.stringify(entry), "EX", OUTLINE_CACHE_TTL_SECONDS)
        .catch(() => {});
    }
    return entry;
  } catch {
    return null;
  }
}

export interface ResolvedScopedFolderDocuments {
  userId?: string;
  folderId: string;
  client: PageIndexClient;
  docs: DocumentItem[];
  resolveFolderMs: number;
  listDocsMs: number;
}

export async function resolveScopedFolderDocuments(params: {
  userId?: string;
  folderId?: string;
  client?: PageIndexClient;
}): Promise<ResolvedScopedFolderDocuments | null> {
  const userId = params.userId?.trim() ? normalizeKnowledgeBaseUserId(params.userId) : undefined;
  const explicitFolderId = params.folderId?.trim() || undefined;
  if (!explicitFolderId && !userId) return null;

  const resolveScope = async () => {
    const folderId = explicitFolderId ?? (await resolveUserFolderId(userId!, params.client));
    return { folderId, client: params.client ?? getPooledPageIndexClient(folderId) };
  };

  const scopeStartedAt = performance.now();
  let { folderId, client } = await resolveScope();
  const resolveFolderMs = Math.round(performance.now() - scopeStartedAt);

  const listStartedAt = performance.now();
  let docs: DocumentItem[];
  try {
    docs = await listFolderDocumentsCached(folderId, client);
  } catch (error) {
    if (explicitFolderId || !userId || !isMissingFolderError(error)) throw error;
    await resetCachedUserFolderId(userId);
    ({ folderId, client } = await resolveScope());
    docs = await listFolderDocumentsCached(folderId, client);
  }
  const listDocsMs = Math.round(performance.now() - listStartedAt);

  return { userId, folderId, client, docs, resolveFolderMs, listDocsMs };
}

export async function getUserDocumentPageImage(
  params: GetUserDocumentPageImageParams,
): Promise<DocumentPageImage | null> {
  const docId = params.docId.trim();
  if (!docId || !Number.isInteger(params.page) || params.page < 1) {
    return null;
  }

  const scope = await resolveScopedFolderDocuments(params);
  if (!scope) return null;
  const { folderId, client, docs } = scope;

  const cacheKey = `${folderId}:${docId}:${params.page}`;
  const cached = pageImageCache.get(cacheKey);
  if (cached) return cached;

  let doc: { pageNum?: number } | undefined = docs.find((d) => d.id === docId);
  if (!doc) {
    try {
      const meta = await client.api.getDocument(docId, params.signal);
      if (meta.folderId !== folderId) return null;
      doc = meta;
    } catch (error) {
      if (
        error instanceof PageIndexError &&
        (error.statusCode === 404 || error.statusCode === 403)
      ) {
        return null;
      }
      throw error;
    }
  }

  if (doc.pageNum !== undefined && params.page > doc.pageNum) {
    return null;
  }

  try {
    const bytes = await client.api.pageImage(docId, params.page, {
      signal: params.signal,
    });
    const image: DocumentPageImage = {
      bytes,
      mimeType: detectImageMimeType(bytes),
    };
    pageImageCache.set(cacheKey, image, PAGE_IMAGE_CACHE_TTL_MS);
    return image;
  } catch (error) {
    if (error instanceof PageIndexError && (error.statusCode === 404 || error.statusCode === 422)) {
      return null;
    }
    throw error;
  }
}
