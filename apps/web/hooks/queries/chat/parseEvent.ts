import type {
  AgentArtifactType,
  CompareEvent,
  DocumentAgentToolStatus,
} from "@satyaki/types";
import {
  isRecord,
  parseEventData,
  parseMcpProviderId,
  parseStringArray,
  parseUsage,
  parseWebSearchMode,
  parseWebSearchSources,
} from "./parseGuards";

export function parseChatEvent(value: unknown): CompareEvent {
  if (!isRecord(value) || typeof value.event !== "string") {
    throw new TypeError("Chat stream returned an invalid event");
  }

  const data = parseEventData(value.data);

  if (value.event === "done") {
    return { event: "done", data: {} };
  }

  if (!isRecord(data)) {
    throw new TypeError(`Chat stream event "${value.event}" has invalid data`);
  }

  if (
    value.event === "search_status" &&
    (data.status === "preparing" ||
      data.status === "searching" ||
      data.status === "done" ||
      data.status === "empty" ||
      data.status === "error")
  ) {
    const mode = parseWebSearchMode(data.mode);
    return {
      event: "search_status",
      data: {
        status: data.status,
        queries: parseStringArray(data.queries ?? [], "search_status.queries"),
        ...(typeof data.provider === "string"
          ? { provider: data.provider }
          : {}),
        ...(mode !== undefined ? { mode } : {}),
        ...(typeof data.error === "string" ? { error: data.error } : {}),
      },
    };
  }

  if (value.event === "search_results" && typeof data.truncated === "boolean") {
    const mode = parseWebSearchMode(data.mode);
    return {
      event: "search_results",
      data: {
        queries: parseStringArray(data.queries ?? [], "search_results.queries"),
        sources: parseWebSearchSources(data.sources),
        truncated: data.truncated,
        ...(typeof data.answer === "string" ? { answer: data.answer } : {}),
        ...(typeof data.provider === "string"
          ? { provider: data.provider }
          : {}),
        ...(mode !== undefined ? { mode } : {}),
      },
    };
  }

  if (
    value.event === "mcp_tool_call" &&
    typeof data.modelId === "string" &&
    typeof data.callId === "string" &&
    typeof data.connectorId === "string" &&
    typeof data.connectorName === "string" &&
    typeof data.toolName === "string" &&
    typeof data.publicToolName === "string" &&
    (data.status === "calling" ||
      data.status === "done" ||
      data.status === "error")
  ) {
    return {
      event: "mcp_tool_call",
      data: {
        modelId: data.modelId,
        callId: data.callId,
        connectorId: data.connectorId,
        connectorName: data.connectorName,
        providerId: parseMcpProviderId(data.providerId),
        toolName: data.toolName,
        publicToolName: data.publicToolName,
        status: data.status,
        ...(isRecord(data.args) ? { args: data.args } : {}),
        ...(typeof data.resultPreview === "string"
          ? { resultPreview: data.resultPreview }
          : {}),
        ...(typeof data.error === "string" ? { error: data.error } : {}),
        ...(typeof data.durationMs === "number"
          ? { durationMs: data.durationMs }
          : {}),
      },
    };
  }

  if (
    value.event === "document_status" &&
    typeof data.documentId === "string" &&
    typeof data.status === "string" &&
    (data.status === "reading_source" ||
      data.status === "editing_latex" ||
      data.status === "compiling_pdf" ||
      data.status === "fixing_latex" ||
      data.status === "ready" ||
      data.status === "failed")
  ) {
    const artifactType: AgentArtifactType =
      data.artifactType === "presentation" ||
      data.artifactType === "document" ||
      data.artifactType === "spreadsheet"
        ? data.artifactType
        : "pdf";
    return {
      event: "document_status",
      data: {
        documentId: data.documentId,
        artifactType,
        status: data.status as DocumentAgentToolStatus,
        ...(typeof data.version === "number" ? { version: data.version } : {}),
        ...(typeof data.title === "string" ? { title: data.title } : {}),
        ...(typeof data.templateId === "string"
          ? { templateId: data.templateId }
          : {}),
        ...(typeof data.message === "string" ? { message: data.message } : {}),
        ...(typeof data.error === "string" ? { error: data.error } : {}),
      },
    };
  }

  if (
    value.event === "document_artifact" &&
    typeof data.documentId === "string" &&
    typeof data.version === "number" &&
    typeof data.title === "string"
  ) {
    const artifactType: AgentArtifactType =
      data.type === "presentation" ||
      data.type === "document" ||
      data.type === "spreadsheet"
        ? data.type
        : "pdf";
    return {
      event: "document_artifact",
      data: {
        documentId: data.documentId,
        version: data.version,
        title: data.title,
        type: artifactType,
        ...(typeof data.templateId === "string"
          ? { templateId: data.templateId }
          : {}),
        ...(typeof data.pdfStoragePath === "string" ||
        data.pdfStoragePath === null
          ? { pdfStoragePath: data.pdfStoragePath }
          : {}),
        ...(Array.isArray(data.warnings)
          ? {
              warnings: data.warnings.filter(
                (w): w is string => typeof w === "string",
              ),
            }
          : {}),
      },
    };
  }

  if (
    value.event === "model_delta" &&
    typeof data.modelId === "string" &&
    typeof data.delta === "string"
  ) {
    return {
      event: "model_delta",
      data: { modelId: data.modelId, delta: data.delta },
    };
  }

  if (
    value.event === "model_done" &&
    typeof data.modelId === "string" &&
    typeof data.totalMs === "number"
  ) {
    return {
      event: "model_done",
      data: {
        modelId: data.modelId,
        ttftMs: typeof data.ttftMs === "number" ? data.ttftMs : data.totalMs,
        totalMs: data.totalMs,
        usage: parseUsage(data.usage),
      },
    };
  }

  if (
    value.event === "model_error" &&
    typeof data.modelId === "string" &&
    typeof data.error === "string"
  ) {
    return {
      event: "model_error",
      data: { modelId: data.modelId, error: data.error },
    };
  }

  throw new TypeError(`Unsupported or malformed chat event "${value.event}"`);
}
