import path from "node:path";
import { S3Client } from "bun";
import { assertSafeStorageKey } from "@satyaki/db";
import { readOptionalS3Config, type S3StorageConfig } from "../../config/env.js";

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export interface ImageObjectStore {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<string>;
  get(key: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

let cachedClient: S3Client | null = null;
let cachedConfigHash: number | bigint | null = null;

function requireS3Config(): S3StorageConfig {
  const config = readOptionalS3Config();
  if (!config) {
    throw new Error(
      "Missing S3 object storage environment variables (S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_BUCKET, S3_PUBLIC_URL).",
    );
  }
  return config;
}

function getS3Client(config: S3StorageConfig): S3Client {
  const hash = Bun.hash(
    `${config.endpoint}\0${config.bucket}\0${config.accessKeyId}\0${config.secretAccessKey}`,
  );
  if (!cachedClient || cachedConfigHash !== hash) {
    cachedClient = new S3Client({
      endpoint: config.endpoint,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      bucket: config.bucket,
    });
    cachedConfigHash = hash;
  }
  return cachedClient;
}

function inferContentType(key: string): string {
  const ext = path.extname(key).slice(1).toLowerCase();
  return CONTENT_TYPE_BY_EXT[ext] ?? "image/png";
}

export function createS3ImageStorage(): ImageObjectStore {
  return {
    async put(key, bytes, contentType) {
      const normalizedKey = assertSafeStorageKey(key);
      const config = requireS3Config();
      await getS3Client(config).write(normalizedKey, bytes, {
        type: contentType,
      });
      return `${config.publicUrl}/${normalizedKey}`;
    },

    async get(key) {
      const normalizedKey = assertSafeStorageKey(key);
      const config = requireS3Config();
      const file = getS3Client(config).file(normalizedKey);
      if (!(await file.exists())) return null;
      return {
        bytes: await file.bytes(),
        contentType: file.type || inferContentType(normalizedKey),
      };
    },

    async delete(key) {
      const normalizedKey = assertSafeStorageKey(key);
      const config = requireS3Config();
      await getS3Client(config).delete(normalizedKey);
    },
  };
}
