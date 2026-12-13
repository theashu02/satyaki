import {
  PDF_PARSER_VERSION,
  PdfValidationError,
  type PdfArtifactRecord,
} from "@satyaki/types";
import type { ToolSet } from "ai";
import { buildCreatePdfTool } from "./tools/create.js";
import { buildEditUploadedPdfTool } from "./tools/edit-uploaded.js";
import { buildPatchPdfTool } from "./tools/patch.js";
import { buildReadPdfTool } from "./tools/read.js";
import { buildPdfSystemGuidance } from "./guidance.js";
import {
  PDF_TOOL_NAMES,
  type PdfAgentTurnContext,
  type PdfToolBundle,
  type PdfToolRuntime,
  type PdfToolState,
} from "./types.js";

export {
  PDF_TOOL_NAMES,
  PDF_TOOL_NAME_SET,
  type PdfAgentTurnContext,
  type PdfToolBundle,
  type PdfToolServices,
  type PdfToolState,
} from "./types.js";
export { buildPdfSystemGuidance } from "./guidance.js";

/**
 * Resolves the authorized PDF tools available for the current chat turn.
 * Keeps rendering completely out of the chat process (only reads indexed metadata
 * and enqueues durable jobs for the separate PDF worker).
 */
export async function buildPdfAgentTools(
  ctx: PdfAgentTurnContext,
): Promise<PdfToolBundle> {
  const { repo } = ctx.services;
  const maxWritesPerTurn = ctx.maxWritesPerTurn ?? 1;

  const chatArtifacts = await repo.listArtifactsForChat(
    ctx.ownerId,
    ctx.chatId,
    20,
  );

  const uploadFieldCounts = new Map<string, number>();
  for (const art of chatArtifacts) {
    if (art.mode === "uploaded") {
      const idx = await repo.getPageIndex(
        ctx.ownerId,
        art.id,
        art.latestVersion,
        PDF_PARSER_VERSION,
      );
      if (idx) {
        uploadFieldCounts.set(
          art.id,
          idx.fields.filter((f) => f.supported && !f.readOnly).length,
        );
      }
    }
  }

  let activeArtifact: PdfArtifactRecord | null = null;
  if (ctx.activeArtifactId) {
    const candidate = await repo.getArtifactById(
      ctx.ownerId,
      ctx.activeArtifactId,
    );
    if (candidate && candidate.chatId === ctx.chatId) {
      activeArtifact = candidate;
    }
  } else if (chatArtifacts.length === 1) {
    activeArtifact = chatArtifacts[0] ?? null;
  } else if (chatArtifacts.length > 1) {
    // Default to the most recently updated generated PDF if one was created in this chat
    activeArtifact = chatArtifacts.find((a) => a.mode === "generated") ?? null;
  }

  const state: PdfToolState = {
    writesCount: 0,
    hasReadUntrustedPdf: false,
    inspectedRevisions: new Map<string, number>(),
    queuedJobIds: [],
  };

  const resolveAuthorizedArtifact = async (
    artifactId: string,
  ): Promise<PdfArtifactRecord> => {
    const artifact = await repo.getArtifactById(ctx.ownerId, artifactId);
    if (!artifact || artifact.chatId !== ctx.chatId) {
      throw new PdfValidationError(
        "FORBIDDEN",
        "PDF artifact not found or not accessible in this chat.",
      );
    }
    return artifact;
  };

  const ensureWriteBudget = () => {
    if (state.writesCount >= maxWritesPerTurn) {
      throw new PdfValidationError(
        "WRITE_LIMIT_EXCEEDED",
        `At most ${maxWritesPerTurn} PDF write operation is permitted per turn.`,
      );
    }
  };

  const ensureInspectedLatest = (
    artifact: PdfArtifactRecord,
    baseVersion: number,
  ) => {
    if (baseVersion < artifact.latestVersion) {
      throw new PdfValidationError(
        "READ_ONLY_REVISION",
        `Version v${baseVersion} is read-only. Inspect and target latest version v${artifact.latestVersion}.`,
      );
    }
    if (baseVersion !== artifact.latestVersion) {
      throw new PdfValidationError(
        "STALE_REVISION",
        `Requested baseVersion v${baseVersion} does not match latest version v${artifact.latestVersion}.`,
      );
    }
    const inspectedVersion = state.inspectedRevisions.get(artifact.id);
    if (inspectedVersion === undefined) {
      throw new PdfValidationError(
        "UNREAD_REVISION",
        `You must call read_pdf on artifact "${artifact.id}" v${baseVersion} before editing it.`,
      );
    }
    if (inspectedVersion !== baseVersion) {
      throw new PdfValidationError(
        "STALE_REVISION",
        `Inspected revision v${inspectedVersion} does not match target baseVersion v${baseVersion}. Call read_pdf on v${baseVersion} first.`,
      );
    }
  };

  const runtime: PdfToolRuntime = {
    ctx,
    state,
    resolveAuthorizedArtifact,
    ensureWriteBudget,
    ensureInspectedLatest,
  };

  const tools: ToolSet = {};
  tools[PDF_TOOL_NAMES.create] = buildCreatePdfTool(runtime);

  if (chatArtifacts.length > 0 || activeArtifact) {
    tools[PDF_TOOL_NAMES.read] = buildReadPdfTool(runtime);
  }

  if (chatArtifacts.some((artifact) => artifact.mode === "generated")) {
    tools[PDF_TOOL_NAMES.patch] = buildPatchPdfTool(runtime);
  }

  if (
    chatArtifacts.some(
      (artifact) => artifact.mode === "uploaded" && !artifact.isSigned,
    )
  ) {
    tools[PDF_TOOL_NAMES.editUploaded] = buildEditUploadedPdfTool(runtime);
  }

  return {
    tools,
    toolNames: Object.keys(tools),
    systemGuidance: buildPdfSystemGuidance({
      artifacts: chatArtifacts,
      activeArtifact,
      selectedVersion: ctx.selectedVersion,
      uploadFieldCounts,
    }),
    state,
  };
}
