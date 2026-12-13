import {
  createPdfRepositoryFromEnv,
  createPdfStorageFromEnv,
} from "@satyaki/db/pdf";
import { resolvePdfWorkerRuntimeConfig } from "./common/config/worker-runtime.js";
import { GotenbergRenderer } from "./services/pdf-rendering/index.js";
import { PdfWorker } from "./services/job-processing/index.js";

export * from "./services/pdf-rendering/index.js";
export * from "./services/html-generation/index.js";
export * from "./services/pdf-verification/index.js";
export * from "./services/upload-editing/index.js";
export * from "./services/upload-inspection/index.js";
export * from "./services/job-processing/index.js";

if (import.meta.main) {
  const repo = createPdfRepositoryFromEnv();
  const storage = createPdfStorageFromEnv();
  const renderer = new GotenbergRenderer();

  const { concurrency, leaseMs } = resolvePdfWorkerRuntimeConfig();

  const worker = new PdfWorker({
    repo,
    storage,
    renderer,
    concurrency: Number.isFinite(concurrency) ? concurrency : 2,
    leaseMs: Number.isFinite(leaseMs) ? leaseMs : 30_000,
  });

  const shutdown = async () => {
    console.info("Stopping PDF worker...");
    await worker.stop();
    await repo.close();
    process.exit(0);
  };

  process.once("SIGINT", () => {
    void shutdown();
  });
  process.once("SIGTERM", () => {
    void shutdown();
  });

  await worker.start();
  console.info(
    `PDF worker started (storage=${storage.backend}, concurrency=${concurrency})`,
  );
}
