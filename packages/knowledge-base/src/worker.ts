import { RedisClient } from "bun";
import {
  createBunRedisClient,
  Queue,
  Worker,
  type ConnectionOptions,
  type Job,
} from "bullmq";
import type { PageIndexClient } from "@pageindex/sdk";
import {
  createDocumentStorageFromEnv,
  type DocumentStorageAdapter,
} from "@satyaki/db/documents";
import { createPageIndexClient } from "./client.js";
import {
  processDocument,
  type DocumentJobData,
  type DocumentProcessResult,
} from "./pipeline.js";

export const KNOWLEDGE_BASE_QUEUE_NAME = "knowledge-base-documents";

export function createValkeyConnection(
  url = Bun.env.VALKEY_URL,
): ConnectionOptions {
  if (!url) {
    throw new Error("Missing VALKEY_URL in environment.");
  }
  return createBunRedisClient(new RedisClient(url));
}

export function createDocumentQueue(
  connection: ConnectionOptions = createValkeyConnection(),
): Queue<DocumentJobData, DocumentProcessResult> {
  return new Queue<DocumentJobData, DocumentProcessResult>(
    KNOWLEDGE_BASE_QUEUE_NAME,
    {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2_000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    },
  );
}

export function enqueueDocument(
  queue: Queue<DocumentJobData, DocumentProcessResult>,
  data: DocumentJobData,
): Promise<Job<DocumentJobData, DocumentProcessResult>> {
  return queue.add("process-document", data);
}

export function createDocumentWorker(options?: {
  connection?: ConnectionOptions;
  client?: PageIndexClient;
  storage?: DocumentStorageAdapter;
  concurrency?: number;
}): Worker<DocumentJobData, DocumentProcessResult> {
  const connection = options?.connection ?? createValkeyConnection();
  const client = options?.client ?? createPageIndexClient();
  const storage = options?.storage ?? createDocumentStorageFromEnv();

  return new Worker<DocumentJobData, DocumentProcessResult>(
    KNOWLEDGE_BASE_QUEUE_NAME,
    async (job) => processDocument(job.data, { client, storage }),
    {
      connection,
      concurrency: options?.concurrency ?? 3,
    },
  );
}
