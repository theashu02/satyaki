import {
  GeneratedPdfSourceSchema,
  PDF_LIMITS,
  PDF_PARSER_VERSION,
  PdfValidationError,
  ReadPdfInputSchema,
  type PdfPageIndexRecord,
} from "@satyaki/types";
import { tool, type ToolSet } from "ai";
import {
  clampText,
  summarizeBlockOutline,
  wrapUntrustedPdfText,
} from "../helpers.js";
import type { PdfToolRuntime } from "../types.js";

export function buildReadPdfTool(runtime: PdfToolRuntime): ToolSet[string] {
  const { ctx, state, resolveAuthorizedArtifact } = runtime;
  const { repo, storage } = ctx.services;

  return tool({
    description:
      "Inspect a PDF revision (outline, selected blocks with block IDs, selected pages with citations, form field descriptors, or keyword search hits) with version and truncation flag.",
    inputSchema: ReadPdfInputSchema,
    execute: async (input) => {
      try {
        const artifact = await resolveAuthorizedArtifact(input.artifactId);
        const targetVersion = input.version ?? artifact.latestVersion;
        const versionRecord = await repo.getArtifactVersion(
          ctx.ownerId,
          artifact.id,
          targetVersion,
        );
        if (!versionRecord) {
          return {
            ok: false,
            errorCode: "NOT_FOUND",
            error: `Revision v${targetVersion} was not found for artifact "${artifact.id}".`,
          };
        }

        state.hasReadUntrustedPdf = true;
        state.inspectedRevisions.set(artifact.id, targetVersion);
        ctx.onUntrustedDocumentRead?.();

        const maxChars = Math.min(input.maxChars, PDF_LIMITS.maxReadChars);

        if (artifact.mode === "generated") {
          const rawSource = await storage.getJson<unknown>(
            versionRecord.sourceKey,
          );
          const source = GeneratedPdfSourceSchema.parse(rawSource);

          if (input.mode === "outline") {
            const outline = source.blocks.map(summarizeBlockOutline);
            const serialized = JSON.stringify(outline);
            const clipped = clampText(serialized, maxChars);
            return {
              ok: true,
              artifactId: artifact.id,
              title: artifact.title,
              mode: "generated",
              version: targetVersion,
              latestVersion: artifact.latestVersion,
              editable: targetVersion === artifact.latestVersion,
              pageCount: versionRecord.pageCount,
              template: source.template,
              pageSize: source.pageSize,
              blockCount: source.blocks.length,
              truncated: clipped.truncated,
              content: wrapUntrustedPdfText(clipped.text),
            };
          }

          if (input.mode === "blocks") {
            const wanted =
              input.blockIds && input.blockIds.length > 0
                ? source.blocks.filter((b) => input.blockIds?.includes(b.id))
                : source.blocks;
            const serialized = JSON.stringify(wanted);
            const clipped = clampText(serialized, maxChars);
            return {
              ok: true,
              artifactId: artifact.id,
              title: artifact.title,
              mode: "generated",
              version: targetVersion,
              latestVersion: artifact.latestVersion,
              editable: targetVersion === artifact.latestVersion,
              pageCount: versionRecord.pageCount,
              truncated: clipped.truncated,
              content: wrapUntrustedPdfText(clipped.text),
            };
          }

          if (input.mode === "search") {
            const q = (input.query ?? "").trim().toLowerCase();
            if (!q) {
              return {
                ok: false,
                errorCode: "INVALID_BLOCK_TARGET",
                error: "Search mode requires a non-empty query.",
              };
            }
            const hits = source.blocks.filter((b) =>
              JSON.stringify(b).toLowerCase().includes(q),
            );
            const clipped = clampText(JSON.stringify(hits), maxChars);
            return {
              ok: true,
              artifactId: artifact.id,
              title: artifact.title,
              mode: "generated",
              version: targetVersion,
              hitCount: hits.length,
              truncated: clipped.truncated,
              content: wrapUntrustedPdfText(clipped.text),
            };
          }

          const clipped = clampText(JSON.stringify(source.blocks), maxChars);
          return {
            ok: true,
            artifactId: artifact.id,
            title: artifact.title,
            mode: "generated",
            version: targetVersion,
            pageCount: versionRecord.pageCount,
            fields: [],
            truncated: clipped.truncated,
            content: wrapUntrustedPdfText(clipped.text),
          };
        }

        const pageIndex: PdfPageIndexRecord | null = await repo.getPageIndex(
          ctx.ownerId,
          artifact.id,
          targetVersion,
          PDF_PARSER_VERSION,
        );
        if (!pageIndex) {
          return {
            ok: false,
            errorCode: "NOT_FOUND",
            error:
              "Page index is not yet available for this uploaded revision.",
          };
        }

        const editableFields = pageIndex.fields.filter(
          (f) => f.supported && !f.readOnly,
        );
        const flaggedScanPages = pageIndex.pages
          .filter((p) => p.needsOcrOrVisualInspection)
          .map((p) => p.pageNumber);

        if (input.mode === "fields") {
          return {
            ok: true,
            artifactId: artifact.id,
            title: artifact.title,
            mode: "uploaded",
            version: targetVersion,
            latestVersion: artifact.latestVersion,
            editable:
              targetVersion === artifact.latestVersion && !pageIndex.isSigned,
            isSigned: pageIndex.isSigned,
            hasUnsupportedForms: pageIndex.hasUnsupportedForms,
            pageCount: pageIndex.pageCount,
            fields: pageIndex.fields,
            editableFields,
            truncated: false,
          };
        }

        if (input.mode === "outline") {
          const summary = pageIndex.pages.map((p) => ({
            pageNumber: p.pageNumber,
            widthPt: p.widthPt,
            heightPt: p.heightPt,
            rotation: p.rotation,
            charCount: p.charCount,
            needsOcrOrVisualInspection: p.needsOcrOrVisualInspection,
            preview: p.text.replace(/\s+/g, " ").trim().slice(0, 140),
          }));
          const clipped = clampText(JSON.stringify(summary), maxChars);
          return {
            ok: true,
            artifactId: artifact.id,
            title: artifact.title,
            mode: "uploaded",
            version: targetVersion,
            latestVersion: artifact.latestVersion,
            editable:
              targetVersion === artifact.latestVersion && !pageIndex.isSigned,
            isSigned: pageIndex.isSigned,
            hasUnsupportedForms: pageIndex.hasUnsupportedForms,
            pageCount: pageIndex.pageCount,
            fieldCount: pageIndex.fields.length,
            editableFields,
            flaggedScanPages,
            truncated: clipped.truncated,
            content: wrapUntrustedPdfText(clipped.text),
          };
        }

        if (input.mode === "search") {
          const q = (input.query ?? "").trim().toLowerCase();
          if (!q) {
            return {
              ok: false,
              errorCode: "INVALID_PAGE_OPERATION",
              error: "Search mode requires a non-empty query.",
            };
          }
          const hits = pageIndex.pages
            .filter((p) => p.text.toLowerCase().includes(q))
            .map((p) => {
              const idx = p.text.toLowerCase().indexOf(q);
              const start = Math.max(0, idx - 80);
              const end = Math.min(p.text.length, idx + q.length + 120);
              return {
                pageNumber: p.pageNumber,
                citation: `p.${p.pageNumber}`,
                excerpt: p.text.slice(start, end),
              };
            });
          const clipped = clampText(JSON.stringify(hits), maxChars);
          return {
            ok: true,
            artifactId: artifact.id,
            title: artifact.title,
            mode: "uploaded",
            version: targetVersion,
            hitCount: hits.length,
            truncated: clipped.truncated,
            content: wrapUntrustedPdfText(clipped.text),
          };
        }

        const requestedPages =
          input.pageNumbers && input.pageNumbers.length > 0
            ? input.pageNumbers
            : Array.from(
                { length: Math.min(pageIndex.pageCount, 5) },
                (_, i) => i + 1,
              );
        const selected = requestedPages
          .map((num) => pageIndex.pages.find((p) => p.pageNumber === num))
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .map((p) => ({
            pageNumber: p.pageNumber,
            citation: `p.${p.pageNumber}`,
            rotation: p.rotation,
            needsOcrOrVisualInspection: p.needsOcrOrVisualInspection,
            text: p.needsOcrOrVisualInspection
              ? `${p.text}\n[Flag: low extractable text — needs OCR or visual inspection.]`
              : p.text,
          }));

        const clipped = clampText(JSON.stringify(selected), maxChars);
        return {
          ok: true,
          artifactId: artifact.id,
          title: artifact.title,
          mode: "uploaded",
          version: targetVersion,
          latestVersion: artifact.latestVersion,
          pageCount: pageIndex.pageCount,
          editableFields,
          flaggedScanPages,
          truncated: clipped.truncated,
          content: wrapUntrustedPdfText(clipped.text),
        };
      } catch (error) {
        if (error instanceof PdfValidationError) {
          return { ok: false, errorCode: error.code, error: error.message };
        }
        return {
          ok: false,
          errorCode: "INTERNAL_ERROR",
          error: "Failed to read PDF revision.",
        };
      }
    },
  });
}
