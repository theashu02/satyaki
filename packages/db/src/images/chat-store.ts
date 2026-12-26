import type { Collection } from "mongodb";
import type {
  GeneratedImageRecord,
  ImageAspectRatio,
  ImageListResponse,
} from "@satyaki/types";
import { resolveDatabaseBackendFromEnv } from "../shared/env.js";
import { acquireSharedMongoClient } from "../shared/mongo.js";

/** Hardcoded placeholder user ID until real authentication is wired. */
export const DUMMY_IMAGE_USER_ID = "dummy-user-1";

export interface ImageChatImageRef {
  id: string;
  key: string;
  url: string;
  originalPrompt: string;
  refinedPrompt: string;
  aspectRatio: ImageAspectRatio;
  action: "generated" | "edited";
  contentType: string;
  createdAt: number;
}

export interface ImageChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  image?: ImageChatImageRef;
  createdAt: number;
}

export interface ImageChatSession {
  sessionId: string;
  userId: string;
  title: string;
  latestImageKey: string | null;
  latestImageUrl: string | null;
  messages: ImageChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface ImageChatSummary {
  sessionId: string;
  userId: string;
  title: string;
  latestImageUrl: string | null;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface AppendImageChatOptions {
  title?: string;
  latestImage?: { key: string; url: string };
}

export interface ImageChatStore {
  getSession(userId: string, sessionId: string): Promise<ImageChatSession | null>;
  listSessions(userId: string, limit?: number): Promise<ImageChatSummary[]>;
  setLatestImage(
    userId: string,
    sessionId: string,
    image: { key: string; url: string; title?: string },
  ): Promise<void>;
  appendMessages(
    userId: string,
    sessionId: string,
    messages: readonly ImageChatMessage[],
    options?: AppendImageChatOptions,
  ): Promise<ImageChatSession>;
  deleteSession(userId: string, sessionId: string): Promise<ImageChatSession | null>;
  listImages(
    userId: string,
    params?: { limit?: number; offset?: number },
  ): Promise<ImageListResponse>;
  getImage(userId: string, imageId: string): Promise<GeneratedImageRecord | null>;
  removeImage(userId: string, imageId: string): Promise<GeneratedImageRecord | null>;
  close?(): Promise<void> | void;
}

interface ImageChatDocument extends ImageChatSession {
  _id: string;
}

function makeDocId(userId: string, sessionId: string): string {
  return `${userId}:${sessionId}`;
}

function toSession(doc: ImageChatDocument): ImageChatSession {
  return {
    sessionId: doc.sessionId,
    userId: doc.userId,
    title: doc.title,
    latestImageKey: doc.latestImageKey ?? null,
    latestImageUrl: doc.latestImageUrl ?? null,
    messages: doc.messages ?? [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toSummary(doc: ImageChatSession): ImageChatSummary {
  return {
    sessionId: doc.sessionId,
    userId: doc.userId,
    title: doc.title,
    latestImageUrl: doc.latestImageUrl,
    messageCount: doc.messages.length,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toGeneratedImageRecord(ref: ImageChatImageRef): GeneratedImageRecord {
  return {
    id: ref.id,
    key: ref.key,
    imageUrl: ref.url,
    originalPrompt: ref.originalPrompt,
    refinedPrompt: ref.refinedPrompt,
    aspectRatio: ref.aspectRatio,
    steps: 4,
    contentType: ref.contentType,
    createdAt: ref.createdAt,
  };
}

function collectImagesFromSessions(
  sessions: readonly ImageChatSession[],
): GeneratedImageRecord[] {
  const seen = new Set<string>();
  const records: GeneratedImageRecord[] = [];
  for (const session of sessions) {
    for (const msg of session.messages) {
      if (msg.image && !seen.has(msg.image.id)) {
        seen.add(msg.image.id);
        records.push(toGeneratedImageRecord(msg.image));
      }
    }
  }
  records.sort((a, b) => b.createdAt - a.createdAt);
  return records;
}

function normalizePage(params?: { limit?: number; offset?: number }) {
  return {
    limit: Math.min(100, Math.max(1, Math.trunc(params?.limit ?? 40))),
    offset: Math.max(0, Math.trunc(params?.offset ?? 0)),
  };
}

function stripMessageImage(
  messages: readonly ImageChatMessage[],
  imageId: string,
): ImageChatMessage[] {
  return messages.map((msg) => {
    if (msg.image?.id !== imageId) return msg;
    const { image: _removed, ...rest } = msg;
    return rest;
  });
}

function deriveTitle(
  messages: readonly ImageChatMessage[],
  fallback?: string,
): string {
  const candidate =
    fallback?.trim() ||
    messages.find((m) => m.role === "user")?.content.trim() ||
    "Untitled image chat";
  return candidate.slice(0, 80);
}

export class MongoImageChatStore implements ImageChatStore {
  private readonly mongo: ReturnType<typeof acquireSharedMongoClient>;
  private collectionPromise: Promise<Collection<ImageChatDocument>> | null = null;

  constructor(
    uri: string,
    private readonly dbName: string,
  ) {
    this.mongo = acquireSharedMongoClient(uri);
  }

  private collection(): Promise<Collection<ImageChatDocument>> {
    if (!this.collectionPromise) {
      this.collectionPromise = (async () => {
        const db = await this.mongo.getDb(this.dbName);
        const col = db.collection<ImageChatDocument>("image_chats");
        await Promise.all([
          col.createIndex({ userId: 1, sessionId: 1 }, { unique: true }),
          col.createIndex({ userId: 1, updatedAt: -1 }),
          col.createIndex({ userId: 1, "messages.image.id": 1 }),
        ]);
        return col;
      })().catch((error) => {
        this.collectionPromise = null;
        throw error;
      });
    }
    return this.collectionPromise;
  }

  async getSession(
    userId: string,
    sessionId: string,
  ): Promise<ImageChatSession | null> {
    const doc = await (await this.collection()).findOne({
      _id: makeDocId(userId, sessionId),
    });
    return doc ? toSession(doc) : null;
  }

  async listSessions(userId: string, limit = 40): Promise<ImageChatSummary[]> {
    const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit)));
    const docs = await (await this.collection())
      .find({ userId })
      .sort({ updatedAt: -1 })
      .limit(safeLimit)
      .toArray();
    return docs.map((doc) => toSummary(toSession(doc)));
  }

  async setLatestImage(
    userId: string,
    sessionId: string,
    image: { key: string; url: string; title?: string },
  ): Promise<void> {
    const now = Date.now();
    await (await this.collection()).updateOne(
      { _id: makeDocId(userId, sessionId) },
      {
        $set: {
          latestImageKey: image.key,
          latestImageUrl: image.url,
          updatedAt: now,
        },
        $setOnInsert: {
          sessionId,
          userId,
          title: image.title?.trim().slice(0, 80) || "Untitled image chat",
          messages: [],
          createdAt: now,
        },
      },
      { upsert: true },
    );
  }

  async appendMessages(
    userId: string,
    sessionId: string,
    messages: readonly ImageChatMessage[],
    options?: AppendImageChatOptions,
  ): Promise<ImageChatSession> {
    const now = Date.now();
    const setFields: Partial<ImageChatDocument> = { updatedAt: now };
    const setOnInsertFields: Partial<ImageChatDocument> = {
      sessionId,
      userId,
      title: deriveTitle(messages, options?.title),
      createdAt: now,
    };

    if (options?.latestImage) {
      setFields.latestImageKey = options.latestImage.key;
      setFields.latestImageUrl = options.latestImage.url;
    } else {
      setOnInsertFields.latestImageKey = null;
      setOnInsertFields.latestImageUrl = null;
    }

    if (messages.length === 0) {
      setOnInsertFields.messages = [];
    }

    const updated = await (await this.collection()).findOneAndUpdate(
      { _id: makeDocId(userId, sessionId) },
      {
        $set: setFields,
        $setOnInsert: setOnInsertFields,
        ...(messages.length > 0
          ? { $push: { messages: { $each: [...messages] } } }
          : {}),
      },
      { upsert: true, returnDocument: "after" },
    );

    if (!updated) {
      throw new Error("Failed to persist image chat session.");
    }
    return toSession(updated);
  }

  async deleteSession(
    userId: string,
    sessionId: string,
  ): Promise<ImageChatSession | null> {
    const deleted = await (await this.collection()).findOneAndDelete({
      _id: makeDocId(userId, sessionId),
    });
    return deleted ? toSession(deleted) : null;
  }

  async listImages(
    userId: string,
    params?: { limit?: number; offset?: number },
  ): Promise<ImageListResponse> {
    const { limit, offset } = normalizePage(params);
    const docs = await (await this.collection())
      .find({ userId })
      .sort({ updatedAt: -1 })
      .toArray();
    const all = collectImagesFromSessions(docs.map(toSession));
    return {
      items: all.slice(offset, offset + limit),
      total: all.length,
      limit,
      offset,
    };
  }

  async getImage(
    userId: string,
    imageId: string,
  ): Promise<GeneratedImageRecord | null> {
    const doc = await (await this.collection()).findOne({
      userId,
      "messages.image.id": imageId,
    });
    if (!doc) return null;
    const match = doc.messages.find((m) => m.image?.id === imageId)?.image;
    return match ? toGeneratedImageRecord(match) : null;
  }

  async removeImage(
    userId: string,
    imageId: string,
  ): Promise<GeneratedImageRecord | null> {
    const col = await this.collection();
    const doc = await col.findOne({ userId, "messages.image.id": imageId });
    if (!doc) return null;
    const match = doc.messages.find((m) => m.image?.id === imageId)?.image;
    if (!match) return null;

    const nextMessages = stripMessageImage(doc.messages, imageId);
    const remainingImages = nextMessages
      .map((m) => m.image)
      .filter((img): img is ImageChatImageRef => Boolean(img));
    const latest = remainingImages[remainingImages.length - 1];

    await col.updateOne(
      { _id: doc._id },
      {
        $set: {
          messages: nextMessages,
          latestImageKey: latest?.key ?? null,
          latestImageUrl: latest?.url ?? null,
          updatedAt: Date.now(),
        },
      },
    );
    return toGeneratedImageRecord(match);
  }

  async close(): Promise<void> {
    this.collectionPromise = null;
    await this.mongo.release();
  }
}

export class MemoryImageChatStore implements ImageChatStore {
  private readonly sessions = new Map<string, ImageChatSession>();

  async getSession(
    userId: string,
    sessionId: string,
  ): Promise<ImageChatSession | null> {
    const existing = this.sessions.get(makeDocId(userId, sessionId));
    return existing
      ? { ...existing, messages: [...existing.messages] }
      : null;
  }

  async listSessions(userId: string, limit = 40): Promise<ImageChatSummary[]> {
    const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit)));
    return [...this.sessions.values()]
      .filter((session) => session.userId === userId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, safeLimit)
      .map(toSummary);
  }

  async setLatestImage(
    userId: string,
    sessionId: string,
    image: { key: string; url: string; title?: string },
  ): Promise<void> {
    const docId = makeDocId(userId, sessionId);
    const now = Date.now();
    const existing = this.sessions.get(docId);
    if (existing) {
      existing.latestImageKey = image.key;
      existing.latestImageUrl = image.url;
      existing.updatedAt = now;
      return;
    }
    this.sessions.set(docId, {
      sessionId,
      userId,
      title: image.title?.trim().slice(0, 80) || "Untitled image chat",
      latestImageKey: image.key,
      latestImageUrl: image.url,
      messages: [],
      createdAt: now,
      updatedAt: now,
    });
  }

  async appendMessages(
    userId: string,
    sessionId: string,
    messages: readonly ImageChatMessage[],
    options?: AppendImageChatOptions,
  ): Promise<ImageChatSession> {
    const docId = makeDocId(userId, sessionId);
    const now = Date.now();
    const existing = this.sessions.get(docId);

    if (existing) {
      existing.messages.push(...messages);
      if (options?.latestImage) {
        existing.latestImageKey = options.latestImage.key;
        existing.latestImageUrl = options.latestImage.url;
      }
      existing.updatedAt = now;
      return { ...existing, messages: [...existing.messages] };
    }

    const created: ImageChatSession = {
      sessionId,
      userId,
      title: deriveTitle(messages, options?.title),
      latestImageKey: options?.latestImage?.key ?? null,
      latestImageUrl: options?.latestImage?.url ?? null,
      messages: [...messages],
      createdAt: now,
      updatedAt: now,
    };
    this.sessions.set(docId, created);
    return { ...created, messages: [...created.messages] };
  }

  async deleteSession(
    userId: string,
    sessionId: string,
  ): Promise<ImageChatSession | null> {
    const docId = makeDocId(userId, sessionId);
    const existing = this.sessions.get(docId) ?? null;
    this.sessions.delete(docId);
    return existing;
  }

  async listImages(
    userId: string,
    params?: { limit?: number; offset?: number },
  ): Promise<ImageListResponse> {
    const { limit, offset } = normalizePage(params);
    const owned = [...this.sessions.values()].filter((s) => s.userId === userId);
    const all = collectImagesFromSessions(owned);
    return {
      items: all.slice(offset, offset + limit),
      total: all.length,
      limit,
      offset,
    };
  }

  async getImage(
    userId: string,
    imageId: string,
  ): Promise<GeneratedImageRecord | null> {
    for (const session of this.sessions.values()) {
      if (session.userId !== userId) continue;
      const match = session.messages.find((m) => m.image?.id === imageId)?.image;
      if (match) return toGeneratedImageRecord(match);
    }
    return null;
  }

  async removeImage(
    userId: string,
    imageId: string,
  ): Promise<GeneratedImageRecord | null> {
    for (const session of this.sessions.values()) {
      if (session.userId !== userId) continue;
      const match = session.messages.find((m) => m.image?.id === imageId)?.image;
      if (!match) continue;

      session.messages = stripMessageImage(session.messages, imageId);
      const remaining = session.messages
        .map((m) => m.image)
        .filter((img): img is ImageChatImageRef => Boolean(img));
      const latest = remaining[remaining.length - 1];
      session.latestImageKey = latest?.key ?? null;
      session.latestImageUrl = latest?.url ?? null;
      session.updatedAt = Date.now();
      return toGeneratedImageRecord(match);
    }
    return null;
  }
}

export function createImageChatStoreFromEnv(): ImageChatStore {
  const backend = resolveDatabaseBackendFromEnv();
  if (backend.kind !== "mongo") {
    throw new Error("Image chat storage requires MONGODB_URI to be configured.");
  }
  return new MongoImageChatStore(backend.uri, backend.dbName);
}
