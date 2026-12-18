import { once } from "node:events";
import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import workerAsset, {
  type AttachmentDataKind,
} from "./validate-data-worker.js" with { type: "file" };
import { DocumentPdfApiError } from "../../errors/document-pdf-api-error.js";

async function readValidatedData(
  file: File,
  kind: AttachmentDataKind,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const worker = new Worker(resolve(import.meta.dir, workerAsset), {
    workerData: { file, kind },
  });
  try {
    const [buffer] = await once(worker, "message", { signal });
    if (buffer instanceof ArrayBuffer) return new Uint8Array(buffer);
    if (kind === "csv")
      throw new DocumentPdfApiError(
        400,
        "INVALID_CSV",
        "Uploaded CSV file is empty or contains invalid binary bytes.",
      );
    throw new DocumentPdfApiError(
      400,
      "INVALID_JSON",
      "Uploaded JSON file is not valid JSON.",
    );
  } finally {
    await worker.terminate();
  }
}

/** One validation worker per API instance at a time. The queued File stays a Blob until its turn. */
export function createDataAttachmentReader() {
  let tail = Promise.resolve();
  return (file: File, kind: AttachmentDataKind, signal?: AbortSignal) => {
    const result = tail.then(() => readValidatedData(file, kind, signal));
    tail = result.then(
      () => {},
      () => {},
    );
    return result;
  };
}
