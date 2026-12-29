import { createDocumentStorageFromEnv } from "@satyaki/db/documents";
import {
  KNOWLEDGE_BASE_QUEUE_NAME,
  createDocumentWorker,
  createPageIndexClient,
  createValkeyConnection,
  type DocumentJobData,
  type DocumentProcessResult,
} from "@satyaki/knowledge-base";
import { readWorkerEnv } from "./config/env.js";
import { logger } from "./logger.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

export interface WorkerHandle {
  on(event: "active", listener: (job: { id?: string; data: DocumentJobData }) => void): unknown;
  on(
    event: "completed",
    listener: (job: { id?: string }, result: DocumentProcessResult) => void,
  ): unknown;
  on(event: "failed", listener: (job: { id?: string } | undefined, error: Error) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  close(): Promise<void>;
}

export interface PageIndexClientHandle {
  close(): Promise<void>;
}

export interface WorkerRuntime {
  worker: WorkerHandle;
  stop: () => Promise<void>;
}

export interface StartWorkerOptions {
  concurrency?: number;
  createWorker?: () => WorkerHandle;
  createClient?: () => PageIndexClientHandle;
}

export function startWorkerRuntime(options?: StartWorkerOptions): WorkerRuntime {
  const env =
    options?.createWorker && options?.createClient
      ? { concurrency: options.concurrency ?? 3, valkeyUrl: "", pageIndexApiKey: "" }
      : readWorkerEnv();
  const concurrency = options?.concurrency ?? env.concurrency;

  const client =
    options?.createClient?.() ?? createPageIndexClient({ apiKey: env.pageIndexApiKey });
  const worker: WorkerHandle =
    options?.createWorker?.() ??
    createDocumentWorker({
      connection: createValkeyConnection(env.valkeyUrl),
      client: client as ReturnType<typeof createPageIndexClient>,
      storage: createDocumentStorageFromEnv(),
      concurrency,
    });

  worker.on("active", (job) => {
    logger.info("Processing knowledge-base job", {
      queue: KNOWLEDGE_BASE_QUEUE_NAME,
      jobId: job.id ?? "unknown",
      fileName: job.data.fileName,
    });
  });

  worker.on("completed", (job, result) => {
    logger.info("Completed knowledge-base job", {
      queue: KNOWLEDGE_BASE_QUEUE_NAME,
      jobId: job.id ?? "unknown",
      docId: result.docId,
      userId: result.userId,
      folderId: result.folderId ?? "root",
      outlineReady: Boolean(result.outlineReady),
      status: result.status,
    });
  });

  worker.on("failed", (job, error) => {
    logger.error("Knowledge-base job failed", {
      queue: KNOWLEDGE_BASE_QUEUE_NAME,
      jobId: job?.id ?? "unknown",
      error: error.message,
    });
  });

  worker.on("error", (error) => {
    logger.error("Knowledge-base worker error", {
      queue: KNOWLEDGE_BASE_QUEUE_NAME,
      error: error.message,
    });
  });

  let stopping = false;

  const stop = async () => {
    if (stopping) return;
    stopping = true;
    logger.info("Graceful worker shutdown initiated", {
      queue: KNOWLEDGE_BASE_QUEUE_NAME,
    });

    const forceExitTimer = setTimeout(() => {
      logger.error("Graceful worker shutdown timed out; forcing exit", {
        timeoutMs: SHUTDOWN_TIMEOUT_MS,
      });
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExitTimer.unref();

    try {
      const results = await Promise.allSettled([worker.close(), client.close()]);
      for (const result of results) {
        if (result.status === "rejected") {
          logger.error("Worker resource teardown failed", {
            error: result.reason instanceof Error ? result.reason.message : String(result.reason),
          });
        }
      }
      logger.info("Graceful worker shutdown complete", {
        queue: KNOWLEDGE_BASE_QUEUE_NAME,
      });
    } finally {
      clearTimeout(forceExitTimer);
    }
  };

  logger.info("Worker listening on queue", {
    queue: KNOWLEDGE_BASE_QUEUE_NAME,
    concurrency,
  });

  return { worker, stop };
}

if (import.meta.main) {
  const runtime = startWorkerRuntime();

  const onSignal = (signal: string) => {
    logger.info("Received shutdown signal", { signal });
    void runtime
      .stop()
      .then(() => {
        process.exit(0);
      })
      .catch((error) => {
        logger.error("Worker shutdown failed", {
          error: error instanceof Error ? error.message : String(error),
        });
        process.exit(1);
      });
  };

  process.once("SIGINT", () => onSignal("SIGINT"));
  process.once("SIGTERM", () => onSignal("SIGTERM"));
}
