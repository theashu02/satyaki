import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { S3Client } from "bun";

export interface PdfStorageObjectStat {
  size: number;
  exists: boolean;
}

export interface PdfStorageAdapter {
  readonly backend: "local" | "s3";
  generateOpaqueKey(prefix: string, ext: string): string;
  generateAttemptStagedKey(params: {
    jobId: string;
    attempt: number;
    kind: "source" | "pdf" | "upload" | "input";
    ext: string;
  }): string;
  putBytes(key: string, bytes: Uint8Array, contentType?: string): Promise<void>;
  getBytes(key: string): Promise<Uint8Array>;
  getByteRange(
    key: string,
    start: number,
    endInclusive: number,
  ): Promise<{ bytes: Uint8Array; totalSize: number }>;
  stat(key: string): Promise<PdfStorageObjectStat>;
  delete(key: string): Promise<void>;
  putJson(key: string, value: unknown): Promise<void>;
  getJson<T>(key: string): Promise<T>;
}

const SAFE_KEY_SEGMENT_RE = /^[a-zA-Z0-9._/-]+$/;

export function assertSafeStorageKey(key: string): string {
  const normalized = key.replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.length > 512 ||
    normalized.includes("..") ||
    normalized.includes("\\") ||
    !SAFE_KEY_SEGMENT_RE.test(normalized)
  ) {
    throw new Error("Invalid opaque storage key.");
  }
  return normalized;
}

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function makeOpaqueKey(prefix: string, ext: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9/_-]/g, "").replace(/^\/+|\/+$/g, "");
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "bin";
  const token = randomBytes(18).toString("hex");
  return `${safePrefix}/${token}.${safeExt}`;
}

function makeAttemptStagedKey(params: {
  jobId: string;
  attempt: number;
  kind: "source" | "pdf" | "upload" | "input";
  ext: string;
}): string {
  const safeJob = params.jobId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeExt = params.ext.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "bin";
  const nonce = randomBytes(8).toString("hex");
  return `staged/${safeJob}/a${params.attempt}-${params.kind}-${nonce}.${safeExt}`;
}

export class LocalPdfStorageAdapter implements PdfStorageAdapter {
  readonly backend = "local" as const;
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolvePath(key: string): string {
    const safeKey = assertSafeStorageKey(key);
    const full = path.resolve(this.rootDir, safeKey);
    const rel = path.relative(this.rootDir, full);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new Error("Storage key escapes root directory.");
    }
    return full;
  }

  generateOpaqueKey(prefix: string, ext: string): string {
    return makeOpaqueKey(prefix, ext);
  }

  generateAttemptStagedKey(params: {
    jobId: string;
    attempt: number;
    kind: "source" | "pdf" | "upload" | "input";
    ext: string;
  }): string {
    return makeAttemptStagedKey(params);
  }

  async putBytes(
    key: string,
    bytes: Uint8Array,
    _contentType?: string,
  ): Promise<void> {
    void _contentType;
    const targetPath = this.resolvePath(key);
    await mkdir(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${randomBytes(6).toString("hex")}.tmp`;
    await writeFile(tmpPath, bytes);
    await rename(tmpPath, targetPath);
  }

  async getBytes(key: string): Promise<Uint8Array> {
    const targetPath = this.resolvePath(key);
    const buf = await readFile(targetPath);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  async getByteRange(
    key: string,
    start: number,
    endInclusive: number,
  ): Promise<{ bytes: Uint8Array; totalSize: number }> {
    const targetPath = this.resolvePath(key);
    const info = await stat(targetPath);
    const totalSize = info.size;
    const clampedStart = Math.max(0, Math.min(start, Math.max(0, totalSize - 1)));
    const clampedEnd = Math.max(
      clampedStart,
      Math.min(endInclusive, Math.max(0, totalSize - 1)),
    );
    const length = totalSize === 0 ? 0 : clampedEnd - clampedStart + 1;
    const buffer = Buffer.alloc(length);
    if (length > 0) {
      const handle = await open(targetPath, "r");
      try {
        await handle.read(buffer, 0, length, clampedStart);
      } finally {
        await handle.close();
      }
    }
    return {
      bytes: new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength),
      totalSize,
    };
  }

  async stat(key: string): Promise<PdfStorageObjectStat> {
    const targetPath = this.resolvePath(key);
    try {
      const info = await stat(targetPath);
      return { exists: info.isFile(), size: info.size };
    } catch {
      return { exists: false, size: 0 };
    }
  }

  async delete(key: string): Promise<void> {
    const targetPath = this.resolvePath(key);
    await rm(targetPath, { force: true });
  }

  async putJson(key: string, value: unknown): Promise<void> {
    const encoded = new TextEncoder().encode(JSON.stringify(value));
    await this.putBytes(key, encoded);
  }

  async getJson<T>(key: string): Promise<T> {
    const bytes = await this.getBytes(key);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  }
}

export class S3PdfStorageAdapter implements PdfStorageAdapter {
  readonly backend = "s3" as const;
  private readonly client: S3Client;

  constructor(options: {
    endpoint: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
  }) {
    this.client = new S3Client({
      endpoint: options.endpoint.replace(/\/+$/, ""),
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
      bucket: options.bucket,
    });
  }

  generateOpaqueKey(prefix: string, ext: string): string {
    return makeOpaqueKey(prefix, ext);
  }

  generateAttemptStagedKey(params: {
    jobId: string;
    attempt: number;
    kind: "source" | "pdf" | "upload" | "input";
    ext: string;
  }): string {
    return makeAttemptStagedKey(params);
  }

  async putBytes(
    key: string,
    bytes: Uint8Array,
    contentType = "application/octet-stream",
  ): Promise<void> {
    const safeKey = assertSafeStorageKey(key);
    await this.client.write(safeKey, bytes, { type: contentType });
  }

  async getBytes(key: string): Promise<Uint8Array> {
    const safeKey = assertSafeStorageKey(key);
    const file = this.client.file(safeKey);
    return new Uint8Array(await file.arrayBuffer());
  }

  async getByteRange(
    key: string,
    start: number,
    endInclusive: number,
  ): Promise<{ bytes: Uint8Array; totalSize: number }> {
    const safeKey = assertSafeStorageKey(key);
    const file = this.client.file(safeKey);
    const info = await file.stat();
    const totalSize = info.size;
    const clampedStart = Math.max(0, Math.min(start, Math.max(0, totalSize - 1)));
    const clampedEnd = Math.max(
      clampedStart,
      Math.min(endInclusive, Math.max(0, totalSize - 1)),
    );
    const slice = file.slice(clampedStart, clampedEnd + 1);
    return {
      bytes: new Uint8Array(await slice.arrayBuffer()),
      totalSize,
    };
  }

  async stat(key: string): Promise<PdfStorageObjectStat> {
    const safeKey = assertSafeStorageKey(key);
    try {
      const info = await this.client.file(safeKey).stat();
      return { exists: true, size: info.size };
    } catch {
      return { exists: false, size: 0 };
    }
  }

  async delete(key: string): Promise<void> {
    const safeKey = assertSafeStorageKey(key);
    try {
      await this.client.delete(safeKey);
    } catch {
      // Ignore missing object on idempotent delete
    }
  }

  async putJson(key: string, value: unknown): Promise<void> {
    const encoded = new TextEncoder().encode(JSON.stringify(value));
    await this.putBytes(key, encoded, "application/json");
  }

  async getJson<T>(key: string): Promise<T> {
    const bytes = await this.getBytes(key);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  }
}

function resolveDefaultLocalStorageDir(): string {
  const configured = process.env.PDF_STORAGE_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  const cwd = process.cwd();
  // Anchor to monorepo root when invoked from apps/api or apps/worker/pdf-worker
  if (cwd.endsWith(path.join("apps", "api"))) {
    return path.resolve(cwd, "..", "..", ".data", "pdf-artifacts");
  }
  if (cwd.endsWith(path.join("apps", "worker", "pdf-worker"))) {
    return path.resolve(cwd, "..", "..", "..", ".data", "pdf-artifacts");
  }
  return path.resolve(cwd, ".data", "pdf-artifacts");
}

export function createPdfStorageFromEnv(): PdfStorageAdapter {
  const backend = process.env.PDF_STORAGE_BACKEND?.trim().toLowerCase();
  const isProd = process.env.NODE_ENV === "production";

  if (backend === "s3" || (isProd && backend !== "local")) {
    const endpoint = process.env.S3_ENDPOINT?.trim();
    const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
    const bucket = process.env.PDF_S3_BUCKET?.trim();

    if (endpoint && accessKeyId && secretAccessKey && bucket) {
      return new S3PdfStorageAdapter({
        endpoint,
        accessKeyId,
        secretAccessKey,
        bucket,
      });
    }
    if (backend === "s3") {
      throw new Error(
        "PDF_STORAGE_BACKEND=s3 requires S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and private PDF_S3_BUCKET.",
      );
    }
  }

  return new LocalPdfStorageAdapter(resolveDefaultLocalStorageDir());
}
