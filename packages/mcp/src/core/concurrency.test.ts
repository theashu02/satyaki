import { expect, it } from "bun:test";
import { mapSettledWithConcurrency } from "./concurrency.js";
import { withTimeoutSignal } from "./http.js";

it("bounds concurrent work, preserves order, and continues after a failure", async () => {
  const releaseFirst = Promise.withResolvers<void>();
  const thirdStarted = Promise.withResolvers<void>();
  let active = 0;
  let peak = 0;
  const result = mapSettledWithConcurrency([0, 1, 2, 3], 2, async (value) => {
    active++;
    peak = Math.max(peak, active);
    try {
      if (value === 0) await releaseFirst.promise;
      if (value === 1) throw new Error("failed connector");
      if (value === 2) thirdStarted.resolve();
      return value;
    } finally {
      active--;
    }
  });
  await thirdStarted.promise;
  releaseFirst.resolve();
  const settled = await result;
  expect(peak).toBe(2);
  expect(settled.map((entry) => entry.status)).toEqual([
    "fulfilled",
    "rejected",
    "fulfilled",
    "fulfilled",
  ]);
  expect(settled[3]).toEqual({ status: "fulfilled", value: 3 });
  await expect(mapSettledWithConcurrency([], 0, async () => 0)).rejects.toThrow(
    RangeError,
  );
});

it("skips cancelled operations and releases timeout listeners on failure", async () => {
  const parent = new AbortController();
  const failure = new Error("operation failed");
  let operationSignal: AbortSignal | undefined;
  await expect(
    withTimeoutSignal(1000, parent.signal, async (signal) => {
      operationSignal = signal;
      throw failure;
    }),
  ).rejects.toBe(failure);
  parent.abort();
  expect(operationSignal?.aborted).toBe(false);

  let called = false;
  await expect(
    withTimeoutSignal(1000, parent.signal, async () => {
      called = true;
    }),
  ).rejects.toThrow();
  expect(called).toBe(false);
});
