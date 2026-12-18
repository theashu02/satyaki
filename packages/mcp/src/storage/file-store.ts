import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { resolveMcpStorePath } from "../core/config.js";
import type { McpConnectionRecord, McpConnectionStore } from "../core/types.js";
import workerAsset from "./file-store-worker.js" with { type: "file" };
import type { StoreRequest } from "./file-store-worker.js";

export class FileMcpConnectionStore implements McpConnectionStore {
  private readonly path: string;
  private worker?: Worker;
  private idleTimer?: ReturnType<typeof setTimeout>;
  private tail: Promise<void> = Promise.resolve();

  constructor(filePath?: string) {
    this.path = resolveMcpStorePath(filePath);
  }

  private stopWorker() {
    clearTimeout(this.idleTimer);
    const worker = this.worker;
    this.worker = undefined;
    return worker?.terminate();
  }

  private async dispatch<T>(request: StoreRequest): Promise<T> {
    clearTimeout(this.idleTimer);
    const worker = (this.worker ??= new Worker(
      resolve(import.meta.dir, workerAsset),
      {
        workerData: this.path,
      },
    ));
    try {
      return await new Promise<T>((resolveReply, reject) => {
        const cleanup = () => {
          worker.off("message", onMessage);
          worker.off("error", onError);
          worker.off("exit", onExit);
        };
        const onMessage = (reply: { value: T } | { error: string }) => {
          cleanup();
          if ("error" in reply) reject(new Error(reply.error));
          else resolveReply(reply.value);
        };
        const onError = (error: Error) => {
          cleanup();
          this.worker = undefined;
          reject(error);
        };
        const onExit = (code: number) =>
          onError(new Error("MCP store worker exited with code " + code));
        worker.once("message", onMessage);
        worker.once("error", onError);
        worker.once("exit", onExit);
        try {
          worker.postMessage(request);
        } catch (error) {
          cleanup();
          reject(error);
        }
      });
    } finally {
      this.idleTimer = setTimeout(() => {
        void this.stopWorker();
      }, 30_000);
      this.idleTimer.unref();
      worker.unref();
    }
  }

  private enqueue<T>(request: StoreRequest): Promise<T> {
    const next = this.tail.then(() => {
      this.worker?.ref();
      return this.dispatch<T>(request);
    });
    this.tail = next.then(
      () => {},
      () => {},
    );
    return next;
  }

  list() {
    return this.enqueue<McpConnectionRecord[]>({ action: "list" });
  }
  get(id: string) {
    return this.enqueue<McpConnectionRecord | null>({ action: "get", id });
  }
  upsert(record: McpConnectionRecord) {
    return this.enqueue<McpConnectionRecord>({
      action: "upsert",
      record: structuredClone(record),
    });
  }
  delete(id: string) {
    return this.enqueue<boolean>({ action: "delete", id });
  }

  flush(): Promise<void> {
    const closed = this.tail.then(async () => {
      await this.stopWorker();
    });
    this.tail = closed.catch(() => {});
    return closed;
  }
}
