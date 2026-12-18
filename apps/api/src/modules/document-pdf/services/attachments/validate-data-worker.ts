import { parentPort, workerData } from "node:worker_threads";

export default import.meta.path;
export type AttachmentDataKind = "csv" | "json";

if (parentPort) {
  const { file, kind }: { file: Blob; kind: AttachmentDataKind } = workerData;
  const buffer = await file.arrayBuffer();
  const text = new TextDecoder().decode(buffer);
  let valid = true;
  if (kind === "csv") {
    valid = !text.includes("\0") && Boolean(text.trim());
  } else {
    try {
      JSON.parse(text);
    } catch {
      valid = false;
    }
  }
  if (valid) parentPort.postMessage(buffer, [buffer]);
  else parentPort.postMessage(null);
}
