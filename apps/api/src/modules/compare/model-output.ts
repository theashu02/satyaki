import type { EmitCompareEvent } from "./event-stream.js";
import {
  sanitizeProviderError,
  type ModelUsage,
  type TextStreamPart,
  type ToolSet,
} from "@satyaki/ai";

function formatErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error;
  }
  return "Unexpected execution failure";
}

/** Tracks one response across provider attempts and translates SDK chunks to API events. */
export class ModelOutput {
  private readonly startedAt = performance.now();
  private firstTokenMs?: number;
  private meaningful = false;
  private usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };

  constructor(
    private readonly modelId: string,
    private readonly emit: EmitCompareEvent,
  ) {}

  async consume(
    stream: AsyncIterable<TextStreamPart<ToolSet>>,
    signal: AbortSignal,
  ) {
    for await (const part of stream) {
      if (signal.aborted) return;
      if (part.type === "text-delta" && part.text) {
        this.firstTokenMs ??= this.elapsed();
        if (part.text.trim()) this.meaningful = true;
        await this.emit({
          event: "model_delta",
          data: { modelId: this.modelId, delta: part.text },
        });
      } else if (part.type === "error") {
        throw part.error instanceof Error
          ? part.error
          : new Error(formatErrorMessage(part.error));
      } else if (part.type === "finish") {
        this.usage = {
          inputTokens: part.totalUsage.inputTokens ?? 0,
          outputTokens: part.totalUsage.outputTokens ?? 0,
        };
      }
    }
  }

  async finish(fallback?: string) {
    if (!this.meaningful) {
      if (!fallback)
        throw new Error(
          'Model "' + this.modelId + '" produced an empty response.',
        );
      await this.emit({
        event: "model_delta",
        data: { modelId: this.modelId, delta: fallback },
      });
    }
    const totalMs = this.elapsed();
    await this.emit({
      event: "model_done",
      data: {
        modelId: this.modelId,
        ttftMs: this.firstTokenMs ?? totalMs,
        totalMs,
        usage: this.usage,
      },
    });
  }

  async fail(error: unknown) {
    await this.emit({
      event: "model_error",
      data: {
        modelId: this.modelId,
        error: sanitizeProviderError(error, formatErrorMessage(error)),
      },
    });
  }

  private elapsed() {
    return Math.max(0, Math.round(performance.now() - this.startedAt));
  }
}
