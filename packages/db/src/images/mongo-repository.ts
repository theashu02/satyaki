import { MongoClient, type Collection } from "mongodb";
import type { GeneratedImageRecord } from "@satyaki/types";
import { imageListPage, type ImageCatalogStore } from "./repository.js";

interface ImageDocument {
  _id: string;
  ownerId: string;
  createdAt: number;
  record: GeneratedImageRecord;
}

export class MongoImageCatalog implements ImageCatalogStore {
  private readonly client: MongoClient;
  private collectionPromise: Promise<Collection<ImageDocument>> | null = null;

  constructor(
    uri: string,
    private readonly dbName: string,
  ) {
    this.client = new MongoClient(uri, { maxPoolSize: 20, serverSelectionTimeoutMS: 5_000 });
  }

  private collection(): Promise<Collection<ImageDocument>> {
    if (!this.collectionPromise) {
      this.collectionPromise = (async () => {
        await this.client.connect();
        const collection = this.client
          .db(this.dbName)
          .collection<ImageDocument>("generated_images");
        await collection.createIndex({ ownerId: 1, createdAt: -1, _id: -1 });
        return collection;
      })().catch((error) => {
        this.collectionPromise = null;
        throw error;
      });
    }
    return this.collectionPromise;
  }

  async list(ownerId: string, params?: { limit?: number; offset?: number }) {
    const { limit, offset } = imageListPage(params);
    const collection = await this.collection();
    const [docs, total] = await Promise.all([
      collection
        .find({ ownerId })
        .sort({ createdAt: -1, _id: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      collection.countDocuments({ ownerId }),
    ]);
    return { items: docs.map((doc) => doc.record), total, limit, offset };
  }

  async get(ownerId: string, id: string) {
    return (await (await this.collection()).findOne({ _id: id, ownerId }))?.record ?? null;
  }

  async upsert(ownerId: string, record: GeneratedImageRecord) {
    await (
      await this.collection()
    ).updateOne(
      { _id: record.id, ownerId },
      { $set: { record, createdAt: record.createdAt }, $setOnInsert: { ownerId } },
      { upsert: true },
    );
  }

  async remove(ownerId: string, id: string) {
    return (await (await this.collection()).findOneAndDelete({ _id: id, ownerId }))?.record ?? null;
  }

  async close() {
    await this.client.close();
    this.collectionPromise = null;
  }
}
