import type { DocumentStorageAdapter } from "@satyaki/db/documents";

const CHUNK_BYTES = 256 * 1024;

/** Reads at most one storage range per pull, including for a full-file response. */
export function streamDocumentBytes(
  storage: Pick<DocumentStorageAdapter, "getByteRange">,
  key: string,
  start: number,
  end: number,
  signal: AbortSignal,
): ReadableStream<Uint8Array> {
  let offset = start;
  let cancelled = false;
  return new ReadableStream(
    {
      async pull(controller) {
        signal.throwIfAborted();
        if (offset > end) {
          controller.close();
          return;
        }
        const last = Math.min(end, offset + CHUNK_BYTES - 1);
        const { bytes } = await storage.getByteRange(key, offset, last);
        if (cancelled) return;
        signal.throwIfAborted();
        if (!bytes.length || bytes.length > last - offset + 1) {
          throw new Error("Storage returned an invalid PDF byte range.");
        }
        offset += bytes.length;
        controller.enqueue(bytes);
        if (offset > end) controller.close();
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
}
