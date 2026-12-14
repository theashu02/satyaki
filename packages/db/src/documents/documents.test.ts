import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type {
  AgentArtifactType,
  ArtifactDocument,
  ArtifactRevision,
  DocumentAgentToolStatus,
  PdfCompileError,
  PdfCompileResult,
  PdfDocumentStatus,
  PdfVersionSummary,
} from "@satyaki/types";
import {
  buildDocumentPdfStorageKey,
  createArtifactDocument,
  DocumentRepositoryError,
  getArtifactDocumentById,
  getLatestRevision,
  getRevisionByVersion,
  listArtifactDocumentsByConversation,
  listRevisions,
  LocalDocumentStorageAdapter,
  saveNewRevision,
  schema,
  SqliteDocumentRepository,
  updateArtifactDocumentStatus,
} from "../index.js";

describe("Document Artifact Repository & Contracts", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        await rm(dir, { recursive: true, force: true });
      }
    }
  });

  it("exports strictly typed document-agent contracts and Drizzle schema tables", () => {
    const artifactType: AgentArtifactType = "pdf";
    const status: PdfDocumentStatus = "ready";
    const toolStatus: DocumentAgentToolStatus = "compiling_pdf";
    const compileError: PdfCompileError = {
      line: 42,
      message: "Undefined control sequence",
      context: "\\foo{bar}",
    };
    const okResult: PdfCompileResult = {
      ok: true,
      pdfBase64: "JVBERi0xLjQ=",
      warnings: ["Overfull \\hbox"],
      pageCount: 2,
    };
    const errResult: PdfCompileResult = {
      ok: false,
      errors: [compileError],
      rawLogTail: "! Undefined control sequence.",
    };
    const summary: PdfVersionSummary = {
      version: 1,
      promptSummary: "Initial draft",
      templateId: "article-clean",
      status,
      createdAt: new Date().toISOString(),
    };

    expect(artifactType).toBe("pdf");
    expect(toolStatus).toBe("compiling_pdf");
    expect(okResult.ok).toBe(true);
    expect(errResult.ok).toBe(false);
    expect(summary.version).toBe(1);
    expect(schema.artifactDocuments).toBeDefined();
    expect(schema.artifactRevisions).toBeDefined();
  });

  it("creates documents, saves versioned revisions, enforces uniqueness, and isolates users", async () => {
    const repo = new SqliteDocumentRepository(":memory:");

    const doc: ArtifactDocument = await createArtifactDocument(repo, {
      conversationId: "conv_1",
      userId: "user_alice",
      title: "Architecture Spec",
      templateId: "tech-report",
    });

    expect(doc.id).toMatch(/^doc_/);
    expect(doc.type).toBe("pdf");
    expect(doc.currentVersion).toBe(0);
    expect(doc.status).toBe("draft");
    expect(await getLatestRevision(repo, doc.id)).toBeNull();
    expect(await listRevisions(repo, doc.id)).toEqual([]);

    const rev1: ArtifactRevision = await saveNewRevision(repo, {
      documentId: doc.id,
      userId: "user_alice",
      sourceCode: "\\documentclass{article}\\begin{document}v1\\end{document}",
      pdfStoragePath: null,
      promptSummary: "Create initial architecture draft",
      compileWarnings: [],
      status: "compiling",
    });

    expect(rev1.version).toBe(1);
    expect(rev1.pdfStoragePath).toBeNull();

    const rev2 = await saveNewRevision(repo, {
      documentId: doc.id,
      userId: "user_alice",
      expectedVersion: 1,
      sourceCode: "\\documentclass{article}\\begin{document}v2\\end{document}",
      pdfStoragePath: buildDocumentPdfStorageKey(doc.id, 2),
      promptSummary: "Add system diagram section",
      compileWarnings: ["Underfull \\hbox (badness 10000)"],
      status: "ready",
    });

    expect(rev2.version).toBe(2);
    expect(rev2.compileWarnings).toEqual(["Underfull \\hbox (badness 10000)"]);
    expect(rev2.pdfStoragePath).toContain(`documents/${doc.id}/v2-`);

    const updatedDoc = await getArtifactDocumentById(repo, doc.id, {
      userId: "user_alice",
    });
    expect(updatedDoc?.currentVersion).toBe(2);
    expect(updatedDoc?.status).toBe("ready");

    // Latest, specific version, and ordered lists
    const latest = await getLatestRevision(repo, doc.id, {
      userId: "user_alice",
    });
    expect(latest?.version).toBe(2);

    const byV1 = await getRevisionByVersion(repo, doc.id, 1, {
      userId: "user_alice",
    });
    expect(byV1?.id).toBe(rev1.id);

    const descRevisions = await listRevisions(repo, doc.id, {
      userId: "user_alice",
    });
    expect(descRevisions.map((r) => r.version)).toEqual([2, 1]);

    const ascRevisions = await listRevisions(repo, doc.id, {
      userId: "user_alice",
      order: "asc",
    });
    expect(ascRevisions.map((r) => r.version)).toEqual([1, 2]);

    // User isolation checks
    expect(
      await getArtifactDocumentById(repo, doc.id, { userId: "user_bob" }),
    ).toBeNull();
    expect(
      await getLatestRevision(repo, doc.id, { userId: "user_bob" }),
    ).toBeNull();
    expect(
      await getRevisionByVersion(repo, doc.id, 1, { userId: "user_bob" }),
    ).toBeNull();
    expect(
      await listRevisions(repo, doc.id, { userId: "user_bob" }),
    ).toEqual([]);

    // Reject duplicate explicit version per documentId
    let duplicateError: unknown;
    try {
      await saveNewRevision(repo, {
        documentId: doc.id,
        version: 2,
        sourceCode: "\\documentclass{article}\\begin{document}dup\\end{document}",
        promptSummary: "Duplicate v2 attempt",
      });
    } catch (error) {
      duplicateError = error;
    }
    expect(duplicateError).toBeInstanceOf(DocumentRepositoryError);
    expect((duplicateError as DocumentRepositoryError).code).toBe(
      "VERSION_CONFLICT",
    );

    // Reject stale expectedVersion
    let staleError: unknown;
    try {
      await saveNewRevision(repo, {
        documentId: doc.id,
        expectedVersion: 1,
        sourceCode: "\\documentclass{article}\\begin{document}stale\\end{document}",
        promptSummary: "Stale write",
      });
    } catch (error) {
      staleError = error;
    }
    expect(staleError).toBeInstanceOf(DocumentRepositoryError);
    expect((staleError as DocumentRepositoryError).code).toBe("VERSION_CONFLICT");

    // Reject missing document
    let missingError: unknown;
    try {
      await saveNewRevision(repo, {
        documentId: "doc_missing",
        sourceCode: "\\documentclass{article}\\begin{document}x\\end{document}",
        promptSummary: "Missing doc",
      });
    } catch (error) {
      missingError = error;
    }
    expect(missingError).toBeInstanceOf(DocumentRepositoryError);
    expect((missingError as DocumentRepositoryError).code).toBe("NOT_FOUND");

    // Conversation listing & status updates
    const convDocs = await listArtifactDocumentsByConversation(repo, "conv_1", {
      userId: "user_alice",
    });
    expect(convDocs).toHaveLength(1);
    expect(convDocs[0]?.id).toBe(doc.id);

    const erroredDoc = await updateArtifactDocumentStatus(
      repo,
      doc.id,
      "error",
      { userId: "user_alice" },
    );
    expect(erroredDoc?.status).toBe("error");

    await repo.close();
  });

  it("supports initialRevision and local .data storage key roundtrips", async () => {
    const tempDir = await mkdtemp(
      path.join(os.tmpdir(), "satyaki-doc-storage-test-"),
    );
    tempDirs.push(tempDir);

    const repo = new SqliteDocumentRepository(path.join(tempDir, "docs.sqlite"));
    const storage = new LocalDocumentStorageAdapter(
      path.join(tempDir, "artifacts"),
    );

    const pdfBytes = new TextEncoder().encode("%PDF-1.4\n%%EOF");
    const docId = "doc_initial_1";
    const storageKey = buildDocumentPdfStorageKey(docId, 1);
    await storage.putBytes(storageKey, pdfBytes, "application/pdf");

    const doc = await createArtifactDocument(repo, {
      id: docId,
      conversationId: "conv_init",
      userId: "user_alice",
      title: "Resume",
      templateId: "resume-modern",
      status: "ready",
      initialRevision: {
        sourceCode: "\\documentclass{article}\\begin{document}CV\\end{document}",
        pdfStoragePath: storageKey,
        promptSummary: "Initial resume PDF",
        compileWarnings: [],
      },
    });

    expect(doc.currentVersion).toBe(1);
    expect(doc.status).toBe("ready");

    const rev1 = await getLatestRevision(repo, doc.id);
    expect(rev1?.version).toBe(1);
    expect(rev1?.pdfStoragePath).toBe(storageKey);

    const storedBytes = await storage.getBytes(rev1!.pdfStoragePath!);
    expect(new TextDecoder().decode(storedBytes)).toBe("%PDF-1.4\n%%EOF");

    await repo.close();
  });
});
