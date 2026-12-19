import path from "node:path";
import { S3Client } from "bun";
import { assertSafeStorageKey, LocalDocumentStorageAdapter } from "@satyaki/db";

interface StorageConfig {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
}

const IMAGE_CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const LOCAL_IMAGES_DIR = path.resolve(
  process.env.LOCAL_IMAGE_STORAGE_DIR?.trim() ||
    path.join(process.cwd(), ".data", "generated-images"),
);

let cachedClient: S3Client | null = null;
let cachedConfigSignature: string | null = null;
let localAdapter: LocalDocumentStorageAdapter | null = null;

function readOptionalS3Config(): StorageConfig | null {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.S3_BUCKET?.trim();
  const publicUrl = process.env.S3_PUBLIC_URL?.trim();

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    return null;
  }

  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    accessKeyId,
    secretAccessKey,
    bucket,
    publicUrl: publicUrl.replace(/\/+$/, ""),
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

function getLocalAdapter(): LocalDocumentStorageAdapter {
  if (!localAdapter) {
    localAdapter = new LocalDocumentStorageAdapter(LOCAL_IMAGES_DIR);
  }
  return localAdapter;
}

export function isS3ImageStorageConfigured(): boolean {
  return readOptionalS3Config() !== null;
}

export function inferContentTypeFromKey(key: string): string {
  const ext = path.extname(key).slice(1).toLowerCase();
  return IMAGE_CONTENT_TYPE_BY_EXT[ext] ?? "image/jpeg";
}

function getLocalImageBaseUrl(): string {
  const configured = process.env.API_PUBLIC_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const port = process.env.PORT?.trim() || "4000";
  return `http://localhost:${port}`;
}

export async function uploadGeneratedImage(
  buffer: Buffer,
  key: string,
  contentType = "image/jpeg",
): Promise<string> {
  const normalizedKey = assertSafeStorageKey(key);
  const config = readOptionalS3Config();

  if (config) {
    const s3 = getS3Client(config);
    await s3.write(normalizedKey, buffer, { type: contentType });
    return `${config.publicUrl}/${normalizedKey}`;
  }

  if (process.env.ALLOW_LOCAL_IMAGE_STORAGE === "false") {
    throw new Error(
      "Missing S3 object storage environment variables and local image storage is disabled.",
    );
  }

  const adapter = getLocalAdapter();
  await adapter.putBytes(normalizedKey, buffer, contentType);
  const imageId = path.basename(normalizedKey, path.extname(normalizedKey));
  return `${getLocalImageBaseUrl()}/api/images/${encodeURIComponent(imageId)}/file`;
}

export async function readGeneratedImage(
  key: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const normalizedKey = assertSafeStorageKey(key);
  const config = readOptionalS3Config();

  if (config) {
    const s3 = getS3Client(config);
    const file = s3.file(normalizedKey);
    const exists = await file.exists();
    if (!exists) return null;
    const arrayBuffer = await file.arrayBuffer();
    return {
      bytes: new Uint8Array(arrayBuffer),
      contentType: file.type || inferContentTypeFromKey(normalizedKey),
    };
  }

  const adapter = getLocalAdapter();
  const info = await adapter.stat(normalizedKey);
  if (!info.exists) return null;
  const bytes = await adapter.getBytes(normalizedKey);
  return {
    bytes,
    contentType: inferContentTypeFromKey(normalizedKey),
  };
}

export async function deleteGeneratedImage(key: string): Promise<void> {
  const normalizedKey = assertSafeStorageKey(key);
  const config = readOptionalS3Config();

  if (config) {
    const s3 = getS3Client(config);
    await s3.delete(normalizedKey);
    return;
  }

  const adapter = getLocalAdapter();
  await adapter.delete(normalizedKey);
}
