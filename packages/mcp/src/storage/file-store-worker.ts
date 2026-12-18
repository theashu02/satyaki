import { mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import type { McpConnectionRecord } from "../core/types.js";

export type StoreRequest =
  | { action: "get" | "delete"; id: string }
  | { action: "list" }
  | { action: "upsert"; record: McpConnectionRecord };

// Bun's file loader emits this standalone module alongside a bundled server.
export default import.meta.path;

const path: string = workerData;
let cache: Map<string, McpConnectionRecord> | undefined;

async function load() {
  if (cache) return cache;
  const records = new Map<string, McpConnectionRecord>();
  try {
    const file = await Bun.file(path).json();
    if (!Array.isArray(file?.records))
      throw new Error("Invalid MCP connector store.");
    for (const record of file.records) {
      if (typeof record?.id === "string") records.set(record.id, record);
    }
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
      throw error;
  }
  cache = records;
  return records;
}

async function persist(records: Map<string, McpConnectionRecord>) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = path + "." + crypto.randomUUID() + ".tmp";
  try {
    const contents = JSON.stringify(
      { version: 1, records: [...records.values()] },
      null,
      2,
    );
    await writeFile(tmp, contents + "\n", { mode: 0o600, flag: "wx" });
    await rename(tmp, path);
  } finally {
    await unlink(tmp).catch(() => {});
  }
}

async function execute(request: StoreRequest) {
  const records = await load();
  switch (request.action) {
    case "list":
      return [...records.values()];
    case "get":
      return records.get(request.id) ?? null;
    case "delete":
      if (!records.delete(request.id)) return false;
      break;
    case "upsert":
      records.set(request.record.id, request.record);
      break;
  }
  try {
    await persist(records);
  } catch (error) {
    // Reload the last committed snapshot before accepting another operation.
    cache = undefined;
    throw error;
  }
  return request.action === "upsert" ? request.record : true;
}

// The owning store sends one request at a time, including during shutdown.
parentPort?.on("message", async (request: StoreRequest) => {
  try {
    parentPort!.postMessage({ value: await execute(request) });
  } catch (error) {
    parentPort!.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
