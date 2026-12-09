import { S3Client } from "bun";

interface StorageConfig {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
}

let cachedClient: S3Client | null = null;
let cachedConfigSignature: string | null = null;

function readRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing ${name} environment variable for S3 object storage.`,
    );
  }
  return value;
}

function getStorageConfig(): StorageConfig {
  return {
    endpoint: readRequiredEnv("S3_ENDPOINT").replace(/\/+$/, ""),
    accessKeyId: readRequiredEnv("S3_ACCESS_KEY_ID"),
    secretAccessKey: readRequiredEnv("S3_SECRET_ACCESS_KEY"),
    bucket: readRequiredEnv("S3_BUCKET"),
    publicUrl: readRequiredEnv("S3_PUBLIC_URL").replace(/\/+$/, ""),
  };
}

function getS3Client(config: StorageConfig): S3Client {
  const signature = `${config.endpoint}|${config.bucket}|${config.accessKeyId}|${config.secretAccessKey}`;
  if (!cachedClient || cachedConfigSignature !== signature) {
    cachedClient = new S3Client({
      endpoint: config.endpoint,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      bucket: config.bucket,
    });
    cachedConfigSignature = signature;
  }
  return cachedClient;
}

export async function uploadGeneratedImage(
  buffer: Buffer,
  key: string,
  contentType = "image/jpeg",
): Promise<string> {
  const config = getStorageConfig();
  const s3 = getS3Client(config);
  const normalizedKey = key.replace(/^\/+/, "");

  await s3.write(normalizedKey, buffer, { type: contentType });

  return `${config.publicUrl}/${normalizedKey}`;
}
