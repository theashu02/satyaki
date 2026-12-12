import {
  createPdfRepositoryFromEnv,
  createPdfStorageFromEnv,
} from "@satyaki/db/pdf";
import { GotenbergRenderer } from "./gotenbergClient.js";
import { PdfWorker } from "./worker.js";

export * from "./gotenbergClient.js";
export * from "./htmlBuilder.js";
export * from "./pdfVerifier.js";
export * from "./uploadEditor.js";
export * from "./uploadInspector.js";
export * from "./worker.js";

if (import.meta.main) {
  const repo = createPdfRepositoryFromEnv();
  const storage = createPdfStorageFromEnv();
  const renderer = new GotenbergRenderer();

  const concurrency = Number(process.env.PDF_WORKER_CONCURRENCY ?? "2");
  const leaseMs = Number(process.env.PDF_WORKER_LEASE_MS ?? "30000");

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
