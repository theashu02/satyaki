import {
  getToolName,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from "ai";
import type {
  ImageAspectRatio,
  McpToolCallEvent,
  WebSearchMode,
  WebSearchResultData,
} from "@satyaki/types";
import type {
  GeminiGeneratedImage,
  GeminiMessage,
  GeminiWebSearchState,
} from "@/common/types";
import { createCompletedWebSearchState } from "@/common/utils/webSearch";
import { mergeWebSearchStatus } from "@/store/slices/streamHelpers";

export interface SearchStatusStreamData {
  status: "preparing" | "searching" | "done" | "empty" | "error";
  queries: string[];
  provider?: string;
  mode?: WebSearchMode;
  error?: string;
}

export type WorkspaceUIDataTypes = {
  "search-status": SearchStatusStreamData;
  "search-results": WebSearchResultData;
  "mcp-tool-call": McpToolCallEvent & { modelId: string };
};

export type ImageToolOutput =
  | {
      status: "generated" | "edited";
      imageId: string;
      imageKey: string;
      imageUrl: string;
      promptUsed: string;
      aspectRatio?: ImageAspectRatio;
    }
  | {
      status: "error";
      error: string;
    };

export type WorkspaceUIMessage = UIMessage<unknown, WorkspaceUIDataTypes>;
export type WorkspaceUIMessagePart = WorkspaceUIMessage["parts"][number];

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function getMessageParts(
  message:
    | Pick<GeminiMessage, "content" | "parts">
    | WorkspaceUIMessage
    | null
    | undefined,
): WorkspaceUIMessagePart[] {
  if (!message) return [];
  if (Array.isArray(message.parts) && message.parts.length > 0) {
    return message.parts as WorkspaceUIMessagePart[];
  }
  if (
    "content" in message &&
    typeof message.content === "string" &&
    message.content.length > 0
  ) {
    return [{ type: "text", text: message.content }];
  }
  return [];
}

function mapToolStateToMcpStatus(state: string): McpToolCallEvent["status"] {
  if (state === "output-available") return "done";
  if (state === "output-error") return "error";
  return "calling";
}

export function cloneMessageParts(
  parts: readonly WorkspaceUIMessagePart[],
): WorkspaceUIMessagePart[] {
  return structuredClone(parts) as WorkspaceUIMessagePart[];
}

export function toWorkspaceUIMessage(msg: GeminiMessage): WorkspaceUIMessage {
  return {
    id: msg.id,
    role: msg.role,
    parts: cloneMessageParts(getMessageParts(msg)),
  };
}

export function isImageToolPart(
  part: WorkspaceUIMessagePart,
): part is Extract<WorkspaceUIMessagePart, { type: `tool-${string}` }> {
  return part.type === "tool-generateImage" || part.type === "tool-editImage";
}

export function deriveImageFromToolPart(
  part: WorkspaceUIMessagePart,
  fallback: {
    id: string;
    originalPrompt: string;
    aspectRatio?: ImageAspectRatio;
    steps?: number;
    parentImageId?: string;
    sourceAttachmentName?: string;
  },
): GeminiGeneratedImage | undefined {
  if (!isImageToolPart(part)) return undefined;

  const inputObj = isObjectRecord(part.input) ? part.input : undefined;
  const inputPrompt =
    (typeof inputObj?.prompt === "string" ? inputObj.prompt : undefined) ??
    (typeof inputObj?.editPrompt === "string" ? inputObj.editPrompt : undefined) ??
    fallback.originalPrompt;
  const inputAspectRatio =
    typeof inputObj?.aspectRatio === "string"
      ? (inputObj.aspectRatio as ImageAspectRatio)
      : fallback.aspectRatio;
  const isEditTool = part.type === "tool-editImage";

  if (part.state === "output-available") {
    const out = part.output as ImageToolOutput | undefined;
    if (out && (out.status === "generated" || out.status === "edited")) {
      return {
        id: out.imageId,
        originalPrompt: fallback.originalPrompt || inputPrompt,
        refinedPrompt: out.promptUsed,
        stage: "complete",
        imageUrl: out.imageUrl,
        key: out.imageKey,
        error: null,
        aspectRatio: out.aspectRatio ?? inputAspectRatio,
        steps: fallback.steps ?? 4,
        parentImageId:
          fallback.parentImageId ?? (isEditTool ? "previous" : undefined),
        sourceAttachmentName: fallback.sourceAttachmentName,
      };
    }
    const errMsg =
      out && out.status === "error"
        ? out.error
        : "Image generation failed.";
    return {
      id: fallback.id,
      originalPrompt: fallback.originalPrompt || inputPrompt,
      refinedPrompt: null,
      stage: "error",
      imageUrl: null,
      key: null,
      error: errMsg,
      aspectRatio: inputAspectRatio,
      steps: fallback.steps,
      parentImageId: fallback.parentImageId,
      sourceAttachmentName: fallback.sourceAttachmentName,
    };
  }

  if (part.state === "output-error") {
    return {
      id: fallback.id,
      originalPrompt: fallback.originalPrompt || inputPrompt,
      refinedPrompt: null,
      stage: "error",
      imageUrl: null,
      key: null,
      error: part.errorText || "Image generation failed.",
      aspectRatio: inputAspectRatio,
      steps: fallback.steps,
      parentImageId: fallback.parentImageId,
      sourceAttachmentName: fallback.sourceAttachmentName,
    };
  }

  return {
    id: fallback.id,
    originalPrompt: fallback.originalPrompt || inputPrompt,
    refinedPrompt: inputPrompt || null,
    stage: part.state === "input-streaming" ? "refining" : "generating",
    imageUrl: null,
    key: null,
    error: null,
    aspectRatio: inputAspectRatio,
    steps: fallback.steps,
    parentImageId:
      fallback.parentImageId ?? (isEditTool ? "previous" : undefined),
    sourceAttachmentName: fallback.sourceAttachmentName,
  };
}

export interface DerivedMessagePartsView {
  textContent: string;
  generatedImage?: GeminiGeneratedImage;
  webSearch?: GeminiWebSearchState;
  mcpToolCalls: McpToolCallEvent[];
}

export function deriveMessageViewFromParts(
  parts: readonly WorkspaceUIMessagePart[],
  fallback: {
    id: string;
    originalPrompt?: string;
    existingImage?: GeminiGeneratedImage;
    existingWebSearch?: GeminiWebSearchState;
    existingMcpCalls?: readonly McpToolCallEvent[];
  },
): DerivedMessagePartsView {
  const textSegments: string[] = [];
  let generatedImage = fallback.existingImage;
  let webSearch = fallback.existingWebSearch;
  const mcpCallsById = new Map<string, McpToolCallEvent>();

  for (const existing of fallback.existingMcpCalls ?? []) {
    mcpCallsById.set(existing.callId, existing);
  }

  for (const part of parts) {
    if (isTextUIPart(part)) {
      if (part.text) textSegments.push(part.text);
      continue;
    }

    if (isImageToolPart(part)) {
      generatedImage = deriveImageFromToolPart(part, {
        id: fallback.existingImage?.id ?? fallback.id,
        originalPrompt:
          fallback.existingImage?.originalPrompt ??
          fallback.originalPrompt ??
          "",
        aspectRatio: fallback.existingImage?.aspectRatio,
        steps: fallback.existingImage?.steps,
        parentImageId: fallback.existingImage?.parentImageId,
        sourceAttachmentName: fallback.existingImage?.sourceAttachmentName,
      });
      continue;
    }

    if (part.type === "data-search-status") {
      webSearch = mergeWebSearchStatus(webSearch, part.data);
      continue;
    }

    if (part.type === "data-search-results") {
      webSearch = createCompletedWebSearchState(part.data);
      continue;
    }

    if (part.type === "data-mcp-tool-call") {
      const { modelId: _modelId, ...callEvent } = part.data;
      const prev = mcpCallsById.get(callEvent.callId);
      mcpCallsById.set(callEvent.callId, { ...prev, ...callEvent });
      continue;
    }

    if (isToolUIPart(part)) {
      if (mcpCallsById.has(part.toolCallId)) continue;
      const rawName = getToolName(part);
      const status = mapToolStateToMcpStatus(part.state);

      mcpCallsById.set(part.toolCallId, {
        callId: part.toolCallId,
        connectorId: "mcp",
        connectorName: "MCP Tool",
        providerId: "custom",
        toolName: rawName,
        publicToolName: rawName,
        status,
        ...(isObjectRecord(part.input) ? { args: part.input } : {}),
        ...(part.state === "output-available" && part.output !== undefined
          ? { resultPreview: JSON.stringify(part.output).slice(0, 240) }
          : {}),
        ...(part.state === "output-error" && part.errorText
          ? { error: part.errorText }
          : {}),
      });
    }
  }

  return {
    textContent: textSegments.join(""),
    generatedImage,
    webSearch,
    mcpToolCalls: [...mcpCallsById.values()],
  };
}
