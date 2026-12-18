import { expect, it } from "bun:test";
import { streamDocumentBytes } from "./file-stream.js";

it("reads a large range on demand and stops fetching on cancellation", async () => {
  const reads: number[][] = [];
  const storage = {
    async getByteRange(_key: string, start: number, end: number) {
      reads.push([start, end]);
      return { bytes: new Uint8Array(end - start + 1), totalSize: 2_000_000 };
    },
  };
  const reader = streamDocumentBytes(
    storage,
    "file.pdf",
    5,
    1_000_000,
    new AbortController().signal,
  ).getReader();
  expect(reads).toEqual([]);
  const first = await reader.read();
  expect(first.value?.length).toBe(256 * 1024);
  const second = await reader.read();
  expect(second.value?.length).toBe(first.value?.length);
  await reader.cancel();
  expect(reads).toEqual([
    [5, 262148],
    [262149, 524292],
  ]);
});

it("resumes after a short read without skipping bytes", async () => {
  const storage = {
    async getByteRange(_key: string, start: number) {
      return { bytes: Uint8Array.of(start), totalSize: 3 };
    },
  };
  const stream = streamDocumentBytes(
    storage,
    "file.pdf",
    0,
    2,
    new AbortController().signal,
  );
  expect(Array.from(await new Response(stream).bytes())).toEqual([0, 1, 2]);
});
