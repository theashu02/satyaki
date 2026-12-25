import type { Collection } from "mongodb";
import { acquireSharedMongoClient } from "../shared/mongo.js";
import type { StoredMcpConnectorRecord } from "./drizzle-store.js";

interface MongoConnectorDoc<TRecord> {
  _id: string;
  providerId: string;
  updatedAt: string;
  record: TRecord;
}

export class MongoMcpConnectionStore<
  TRecord extends StoredMcpConnectorRecord = StoredMcpConnectorRecord,
> {
  private readonly mongo: ReturnType<typeof acquireSharedMongoClient>;
  private readonly dbName: string;
  private collectionPromise: Promise<
    Collection<MongoConnectorDoc<TRecord>>
  > | null = null;

  constructor(uri: string, dbName = "satyaki_pdf") {
    this.mongo = acquireSharedMongoClient(uri);
    this.dbName = dbName;
  }

  private collection(): Promise<Collection<MongoConnectorDoc<TRecord>>> {
    if (!this.collectionPromise) {
      this.collectionPromise = (async () => {
        const db = await this.mongo.getDb(this.dbName);
        const col = db.collection<MongoConnectorDoc<TRecord>>("mcp_connectors");
        await col.createIndex({ providerId: 1, updatedAt: -1 });
        return col;
      })().catch((error) => {
        this.collectionPromise = null;
        throw error;
      });
    }
    return this.collectionPromise;
  }

  async list(): Promise<TRecord[]> {
    const col = await this.collection();
    const docs = await col
      .find({})
      .sort({ updatedAt: -1, _id: -1 })
      .toArray();
    return docs.map((doc) => doc.record);
  }

  async get(id: string): Promise<TRecord | null> {
    const col = await this.collection();
    const doc = await col.findOne({ _id: id });
    return doc ? doc.record : null;
  }

  async upsert(record: TRecord): Promise<TRecord> {
    const copy = structuredClone(record);
    const col = await this.collection();
    await col.replaceOne(
      { _id: copy.id },
      {
        providerId: copy.providerId,
        updatedAt: copy.updatedAt,
        record: copy,
      },
      { upsert: true },
    );
    return copy;
  }

  async delete(id: string): Promise<boolean> {
    const col = await this.collection();
    const res = await col.deleteOne({ _id: id });
    return res.deletedCount > 0;
  }

  async flush(): Promise<void> {
    this.collectionPromise = null;
    await this.mongo.release();
  }
}
