import { describe, expect, it, spyOn } from "bun:test";
import { EventEmitter } from "node:events";
import type { DocumentJobData, DocumentProcessResult } from "@satyaki/knowledge-base";
import { getWorkerConcurrency, readWorkerEnv } from "./config/env.js";
import { startWorkerRuntime, type WorkerHandle } from "./index.js";

function createFakeWorker(): WorkerHandle & EventEmitter & { closed: number } {
  const emitter = new EventEmitter() as WorkerHandle &
    EventEmitter & { closed: number };
  emitter.closed = 0;
  emitter.close = async () => {
    emitter.closed += 1;
  };
  return emitter;
}

describe("@satyaki/worker config", () => {
  it("validates KB_WORKER_CONCURRENCY bounds", () => {
    const prev = process.env.KB_WORKER_CONCURRENCY;
    try {
      delete process.env.KB_WORKER_CONCURRENCY;
      expect(getWorkerConcurrency()).toBe(3);

      process.env.KB_WORKER_CONCURRENCY = "8";
      expect(getWorkerConcurrency()).toBe(8);

      process.env.KB_WORKER_CONCURRENCY = "0";
      expect(() => getWorkerConcurrency()).toThrow("KB_WORKER_CONCURRENCY");

      process.env.KB_WORKER_CONCURRENCY = "999";
      expect(() => getWorkerConcurrency()).toThrow("KB_WORKER_CONCURRENCY");
    } finally {
      if (prev === undefined) delete process.env.KB_WORKER_CONCURRENCY;
      else process.env.KB_WORKER_CONCURRENCY = prev;
    }
  });

  it("requires VALKEY_URL and PAGEINDEX_API_KEY", () => {
    const prevValkey = process.env.VALKEY_URL;
    const prevKey = process.env.PAGEINDEX_API_KEY;
    try {
      delete process.env.VALKEY_URL;
      delete process.env.PAGEINDEX_API_KEY;
      expect(() => readWorkerEnv()).toThrow("VALKEY_URL");

      process.env.VALKEY_URL = "redis://localhost:6379";
      expect(() => readWorkerEnv()).toThrow("PAGEINDEX_API_KEY");

      process.env.PAGEINDEX_API_KEY = "pi_test_key";
      expect(readWorkerEnv()).toEqual({
        valkeyUrl: "redis://localhost:6379",
        pageIndexApiKey: "pi_test_key",
        concurrency: 3,
      });
    } finally {
      if (prevValkey === undefined) delete process.env.VALKEY_URL;
      else process.env.VALKEY_URL = prevValkey;
      if (prevKey === undefined) delete process.env.PAGEINDEX_API_KEY;
      else process.env.PAGEINDEX_API_KEY = prevKey;
    }
  });
});

describe("@satyaki/worker runtime", () => {
  it("logs job lifecycle events and shuts down resources idempotently", async () => {
    const fakeWorker = createFakeWorker();
    let clientClosed = 0;

    const infoSpy = spyOn(console, "info").mockImplementation(() => {});
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});

    try {
      const runtime = startWorkerRuntime({
        concurrency: 2,
        createWorker: () => fakeWorker,
        createClient: () => ({
          async close() {
            clientClosed += 1;
          },
        }),
      });

      const jobData: DocumentJobData = {
        storageKey: "uploads/test.pdf",
        fileName: "test.pdf",
      };
      const result: DocumentProcessResult = {
        docId: "doc_123",
        name: "test.pdf",
        status: "completed",
        userId: "user_default",
        folderId: "folder_1",
        outlineReady: true,
      };

      fakeWorker.emit("active", { id: "job_1", data: jobData });
      fakeWorker.emit("completed", { id: "job_1" }, result);
      fakeWorker.emit("failed", { id: "job_2" }, new Error("boom"));

      await runtime.stop();
      await runtime.stop();

      expect(fakeWorker.closed).toBe(1);
      expect(clientClosed).toBe(1);

      const infoMessages = infoSpy.mock.calls.map(([line]) =>
        JSON.parse(String(line)) as { message: string; jobId?: string },
      );
      expect(
        infoMessages.some((entry) => entry.message === "Worker listening on queue"),
      ).toBe(true);
      expect(
        infoMessages.some(
          (entry) =>
            entry.message === "Completed knowledge-base job" &&
            entry.jobId === "job_1",
        ),
      ).toBe(true);

      const errorMessages = errorSpy.mock.calls.map(([line]) =>
        JSON.parse(String(line)) as { message: string; jobId?: string },
      );
      expect(
        errorMessages.some(
          (entry) =>
            entry.message === "Knowledge-base job failed" &&
            entry.jobId === "job_2",
        ),
      ).toBe(true);
    } finally {
      infoSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });
});
