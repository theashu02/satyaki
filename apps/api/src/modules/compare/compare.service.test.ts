import { describe, expect, it } from "bun:test";
import type { CompareEvent } from "@satyaki/types";
import { streamCompare } from "./compare.service.js";

describe("streamCompare service", () => {
  it("streams 3 mock candidates and produces a blind judge verdict", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: { prompt: "Compare microservices vs modular monolith" },
      signal: controller.signal,
      isMock: true,
    })) {
      events.push(event);
    }

    const doneEvents = events.filter((e) => e.event === "model_done");
    const judgeResult = events.find((e) => e.event === "judge_result");
    const terminalEvent = events[events.length - 1];

    expect(doneEvents).toHaveLength(3);
    expect(judgeResult).toBeDefined();
    expect(terminalEvent?.event).toBe("done");
  });

  it("skips blind judge workflow when only 1 model is requested", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: {
        prompt: "Single model question",
        models: ["google/gemini-2.5-flash-lite"],
      },
      signal: controller.signal,
      isMock: true,
    })) {
      events.push(event);
    }

    expect(events.some((e) => e.event === "model_done")).toBe(true);
    expect(events.some((e) => e.event === "judge_start")).toBe(false);
    expect(events.some((e) => e.event === "judge_result")).toBe(false);
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("stops streaming immediately when aborted mid-flight", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: { prompt: "Abortable stream" },
      signal: controller.signal,
      isMock: true,
    })) {
      events.push(event);
      if (event.event === "model_delta") {
        controller.abort();
      }
    }

    expect(events.some((e) => e.event === "judge_result")).toBe(false);
    expect(events.some((e) => e.event === "done")).toBe(false);
  });
});
