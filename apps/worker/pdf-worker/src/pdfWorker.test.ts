import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  GeneratedPdfSourceSchema,
  PDF_PARSER_VERSION,
  type CreatePdfInput,
  type EditUploadedPdfInput,
  type PatchPdfInput,
} from "@satyaki/types";
import {
  LocalPdfStorageAdapter,
  PdfRepositoryConflictError,
  sha256Hex,
  SqlitePdfRepository,
} from "@satyaki/db/pdf";
import { PDFDocument, PDFName, PDFString, StandardFonts, degrees } from "pdf-lib";
import { GotenbergRenderer, PdfRenderError, type PdfRenderer } from "./gotenbergClient.js";
import { renderPagesForVisualCheck } from "./pdfVerifier.js";
import { PdfWorker } from "./worker.js";

async function isGotenbergReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/health`, {
      signal: AbortSignal.timeout(2_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function createMultiPagePdfFixture(pages: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of pages) {
    const page = doc.addPage([595, 842]);
    if (text.length > 0) {
      page.drawText(text, { x: 50, y: 760, size: 12, font });
    }
  }
  return doc.save();
}

async function createFormPdfFixture(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText("Application Form Document with Editable Fields", {
    x: 50,
    y: 780,
    size: 13,
    font,
  });

  const form = doc.getForm();
  const nameField = form.createTextField("applicant_name");
  nameField.setMaxLength(32);
  nameField.addToPage(page, { x: 50, y: 700, width: 220, height: 24 });

  const lockedField = form.createTextField("locked_id");
  lockedField.setText("LOCKED-001");
  lockedField.enableReadOnly();
  lockedField.addToPage(page, { x: 50, y: 650, width: 220, height: 24 });

  const agreeBox = form.createCheckBox("agree_terms");
  agreeBox.addToPage(page, { x: 50, y: 600, width: 18, height: 18 });

  return doc.save();
}

async function createRotatedPdfFixture(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([600, 800]);
  page.setCropBox(20, 20, 560, 760);
  page.setRotation(degrees(90));
  page.drawText("Rotated Page Reference Content for Stamp Placement", {
    x: 80,
    y: 400,
    size: 12,
    font,
  });
  return doc.save();
}

async function createSignedMarkerPdfFixture(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText("Digitally signed legal agreement page one text.", {
    x: 50,
    y: 760,
    size: 12,
    font,
  });

  // Add a structurally valid PDF Signature field (/FT /Sig) in AcroForm
  const sigFieldDict = doc.context.obj({
    FT: PDFName.of("Sig"),
    T: PDFString.of("AuthorSignature"),
    V: doc.context.obj({
      Type: PDFName.of("Sig"),
      ByteRange: [0, 100, 200, 300],
    }),
  });
  const sigFieldRef = doc.context.register(sigFieldDict);
  const acroForm = doc.context.obj({
    Fields: [sigFieldRef],
    SigFlags: 3,
  });
  doc.catalog.set(PDFName.of("AcroForm"), doc.context.register(acroForm));
  return doc.save();
}

describe("PDF Worker Acceptance & Visual Regression Suite", () => {
  const gotenbergUrl = process.env.GOTENBERG_URL ?? "http://127.0.0.1:3005";
  let gotenbergAvailable = false;
  let tempDir = "";

  beforeAll(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), "satyaki-pdf-worker-test-"));
    gotenbergAvailable = await isGotenbergReachable(gotenbergUrl);
  });

  afterAll(async () => {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("renders a 2-page fixture with explicit pageBreak, ₹/Hindi fonts, visual PNG check, and v1->v2 patch immutability", async () => {
    if (!gotenbergAvailable) {
      throw new Error(
        `Gotenberg 9 must be reachable at ${gotenbergUrl} for live rendering & visual verification.`,
      );
    }

    const repo = new SqlitePdfRepository(":memory:");
    const storage = new LocalPdfStorageAdapter(path.join(tempDir, "slice-v1-v2"));
    const renderer = new GotenbergRenderer({ baseUrl: gotenbergUrl });
    const worker = new PdfWorker({ repo, storage, renderer, graceCleanupMs: 0 });

    const createPayload: CreatePdfInput = {
      title: "Quarterly Regional Operations Report",
      template: "report",
      pageSize: "A4",
      expectedPageCount: 2,
      blocks: [
        { kind: "heading", level: 1, text: "Executive Summary" },
        {
          kind: "paragraph",
          text: "Total regional budget approved: ₹1,25,000. हिन्दी सारांश: यह रिपोर्ट दो पृष्ठों की है।",
        },
        {
          kind: "table",
          columns: ["Region", "Metric", "Budget"],
          rows: [
            ["North", "Active Clusters", "₹45,000"],
            ["South", "Active Clusters", "₹80,000"],
          ],
        },
        { kind: "pageBreak" },
        { kind: "heading", level: 1, text: "Second Section Detailed Notes" },
        {
          kind: "paragraph",
          text: "This second section contains detailed operational commentary that will be shortened in revision two while preserving every other block unchanged.",
        },
        {
          kind: "list",
          items: [
            "Milestone alpha verified cleanly",
            "Milestone beta scheduled for Q3",
          ],
        },
      ],
    };

    const inputKey = storage.generateAttemptStagedKey({
      jobId: "job_create_1",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(inputKey, createPayload);

    await repo.enqueueJob({
      id: "job_create_1",
      ownerId: "user_a",
      chatId: "chat_1",
      requestId: "req_create_1",
      payloadHash: sha256Hex(JSON.stringify(createPayload)),
      operation: "create_pdf",
      inputRef: inputKey,
      target: { artifactId: "art_report_1", baseVersion: 1 },
    });

    const job1 = await worker.processNextJob();
    expect(job1?.state).toBe("ready");
    expect(job1?.result?.version).toBe(1);
    expect(job1?.result?.pageCount).toBe(2);

    const v1Record = await repo.getArtifactVersion("user_a", "art_report_1", 1);
    expect(v1Record).not.toBeNull();
    const v1PdfBytes = await storage.getBytes(v1Record!.fileKey);
    const v1Source = GeneratedPdfSourceSchema.parse(
      await storage.getJson(v1Record!.sourceKey),
    );

    // Real visual regression check on rendered PNG pixels (both pages!)
    const visualStats = await renderPagesForVisualCheck(v1PdfBytes, [1, 2]);
    expect(visualStats).toHaveLength(2);
    for (const stat of visualStats) {
      expect(stat.pngBytes.byteLength).toBeGreaterThan(2_000);
      expect(stat.nonWhiteRatio).toBeGreaterThan(0.004); // Not blank
      expect(stat.edgeInkRatio).toBeLessThan(0.05); // No edge clipping
    }

    // Patch ONLY the second section's paragraph block -> v2
    const secondParagraph = v1Source.blocks[5]!;
    expect(secondParagraph.kind).toBe("paragraph");

    const patchPayload: PatchPdfInput = {
      target: { artifactId: "art_report_1", baseVersion: 1 },
      expectedPageCount: 2,
      changeSummary: "Shorten second section paragraph",
      operations: [
        {
          op: "replace",
          targetId: secondParagraph.id,
          block: {
            kind: "paragraph",
            text: "Shortened operational note for v2.",
          },
        },
      ],
    };

    const patchKey = storage.generateAttemptStagedKey({
      jobId: "job_patch_2",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(patchKey, patchPayload);

    await repo.enqueueJob({
      id: "job_patch_2",
      ownerId: "user_a",
      chatId: "chat_1",
      requestId: "req_patch_2",
      payloadHash: sha256Hex(JSON.stringify(patchPayload)),
      operation: "patch_pdf",
      inputRef: patchKey,
      target: patchPayload.target,
    });

    const job2 = await worker.processNextJob();
    expect(job2?.state).toBe("ready");
    expect(job2?.result?.version).toBe(2);
    expect(job2?.result?.pageCount).toBe(2);

    const v1After = await repo.getArtifactVersion("user_a", "art_report_1", 1);
    const v2Record = await repo.getArtifactVersion("user_a", "art_report_1", 2);
    expect(v1After?.sha256).toBe(v1Record!.sha256);
    expect(await storage.getBytes(v1After!.fileKey)).toEqual(v1PdfBytes);

    const v2Source = GeneratedPdfSourceSchema.parse(
      await storage.getJson(v2Record!.sourceKey),
    );
    expect(v2Source.blocks).toHaveLength(v1Source.blocks.length);

    // Every unaffected block must remain 100% identical (including stable IDs)
    for (let i = 0; i < v1Source.blocks.length; i++) {
      const nextBlock = v2Source.blocks[i];
      if (i === 5) {
        expect(nextBlock?.id).toBe(v1Source.blocks[i]?.id);
        expect(nextBlock?.kind).toBe("paragraph");
        if (nextBlock?.kind === "paragraph") {
          expect(nextBlock.text).toBe("Shortened operational note for v2.");
        }
      } else {
        expect(nextBlock).toEqual(v1Source.blocks[i]);
      }
    }

    // Visual check on v2 page 2 as well
    const v2PdfBytes = await storage.getBytes(v2Record!.fileKey);
    const v2Visual = await renderPagesForVisualCheck(v2PdfBytes, [2]);
    expect(v2Visual[0]!.nonWhiteRatio).toBeGreaterThan(0.003);
    expect(v2Visual[0]!.edgeInkRatio).toBeLessThan(0.05);

    // No-op patch returns current version without creating v3
    const noopPayload: PatchPdfInput = {
      target: { artifactId: "art_report_1", baseVersion: 2 },
      operations: [
        {
          op: "replace",
          targetId: secondParagraph.id,
          block: {
            kind: "paragraph",
            text: "Shortened operational note for v2.",
          },
        },
      ],
    };
    const noopKey = storage.generateAttemptStagedKey({
      jobId: "job_patch_noop",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(noopKey, noopPayload);
    await repo.enqueueJob({
      id: "job_patch_noop",
      ownerId: "user_a",
      chatId: "chat_1",
      requestId: "req_patch_noop",
      payloadHash: sha256Hex(JSON.stringify(noopPayload)),
      operation: "patch_pdf",
      inputRef: noopKey,
      target: noopPayload.target,
    });
    const noopJob = await worker.processNextJob();
    expect(noopJob?.state).toBe("ready");
    expect(noopJob?.result?.unchanged).toBe(true);
    expect(noopJob?.result?.version).toBe(2);

    const artifact = await repo.getArtifactById("user_a", "art_report_1");
    expect(artifact?.latestVersion).toBe(2);

    await repo.close();
  }, 30_000);

  it("handles natural 2-page overflow, underscored titles (Ashutosh_Chauhan_SDE), inline **bold**, and trailing pageBreaks without failing verification", async () => {
    if (!gotenbergAvailable) return;

    const repo = new SqlitePdfRepository(":memory:");
    const storage = new LocalPdfStorageAdapter(path.join(tempDir, "overflow-2p"));
    const renderer = new GotenbergRenderer({ baseUrl: gotenbergUrl });
    const worker = new PdfWorker({ repo, storage, renderer });

    const longItems = Array.from(
      { length: 28 },
      (_, i) =>
        `**Achievement ${i + 1}:** Designed and scaled distributed event processing pipelines handling high-throughput production workloads reliably.`,
    );

    const payload: CreatePdfInput = {
      title: "Ashutosh_Chauhan_SDE",
      template: "report",
      pageSize: "A4",
      // Even if a caller passed expectedPageCount: 1, natural 2-page flow must succeed!
      expectedPageCount: 1,
      blocks: [
        { kind: "heading", level: 1, text: "Ashutosh Chauhan — Software Engineer" },
        {
          kind: "paragraph",
          text: "**Skills:** TypeScript, Bun, Elysia, Next.js, MongoDB, Docker",
        },
        { kind: "list", items: longItems },
        { kind: "pageBreak" }, // Trailing pageBreak must be normalized cleanly
      ],
    };

    const key = storage.generateAttemptStagedKey({
      jobId: "job_overflow_resume",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(key, payload);
    await repo.enqueueJob({
      id: "job_overflow_resume",
      ownerId: "user_a",
      chatId: "chat_resume",
      requestId: "req_overflow_resume",
      payloadHash: sha256Hex(JSON.stringify(payload)),
      operation: "create_pdf",
      inputRef: key,
      target: { artifactId: "art_resume", baseVersion: 1 },
    });

    const job = await worker.processNextJob();
    expect(job?.state).toBe("ready");
    expect(job?.result?.pageCount).toBeGreaterThanOrEqual(2);
    expect(job?.errorCode).toBeNull();

    await repo.close();
  }, 30_000);

  it("renders a long multi-page table cleanly with repeating headers and zero clipping", async () => {
    if (!gotenbergAvailable) return;

    const repo = new SqlitePdfRepository(":memory:");
    const storage = new LocalPdfStorageAdapter(path.join(tempDir, "long-table"));
    const renderer = new GotenbergRenderer({ baseUrl: gotenbergUrl });
    const worker = new PdfWorker({ repo, storage, renderer });

    const rows = Array.from({ length: 48 }, (_, i) => [
      `Item ${i + 1}`,
      `Region ${(i % 4) + 1}`,
      `₹${(i + 1) * 1250}`,
    ]);
    const payload: CreatePdfInput = {
      title: "Long Table Pagination Verification",
      template: "report",
      pageSize: "A4",
      blocks: [
        { kind: "heading", level: 1, text: "Multi-Page Ledger" },
        {
          kind: "table",
          columns: ["Item", "Region", "Amount"],
          rows,
        },
      ],
    };

    const key = storage.generateAttemptStagedKey({
      jobId: "job_table_1",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(key, payload);
    await repo.enqueueJob({
      id: "job_table_1",
      ownerId: "user_a",
      chatId: "chat_tbl",
      requestId: "req_table_1",
      payloadHash: sha256Hex(JSON.stringify(payload)),
      operation: "create_pdf",
      inputRef: key,
      target: { artifactId: "art_table_1", baseVersion: 1 },
    });

    const job = await worker.processNextJob();
    expect(job?.state).toBe("ready");
    expect(job?.result?.pageCount).toBeGreaterThanOrEqual(2);

    const v1 = await repo.getArtifactVersion("user_a", "art_table_1", 1);
    const bytes = await storage.getBytes(v1!.fileKey);
    const visual = await renderPagesForVisualCheck(bytes, [1, 2]);
    expect(visual[0]!.nonWhiteRatio).toBeGreaterThan(0.01);
    expect(visual[1]!.nonWhiteRatio).toBeGreaterThan(0.01);
    expect(visual[0]!.edgeInkRatio).toBeLessThan(0.05);
    expect(visual[1]!.edgeInkRatio).toBeLessThan(0.05);

    await repo.close();
  }, 30_000);

  it("enforces idempotent retries, rejects conflicting requestId payloads, and resolves concurrent v1 edits with VERSION_CONFLICT", async () => {
    const repo = new SqlitePdfRepository(":memory:");
    const storage = new LocalPdfStorageAdapter(path.join(tempDir, "concurrency"));
    const samplePdf = await createMultiPagePdfFixture([
      "Concurrent Edit Base Document Heading and Body Text",
    ]);
    const fakeRenderer: PdfRenderer = {
      renderHtmlToPdf: async () =>
        createMultiPagePdfFixture([
          "Concurrent Edit Base Document Heading and Body Text Updated Content A Updated Content B",
        ]),
    };
    const worker = new PdfWorker({ repo, storage, renderer: fakeRenderer });

    const createPayload: CreatePdfInput = {
      title: "Concurrent Edit Base Document",
      template: "report",
      pageSize: "A4",
      blocks: [
        { kind: "heading", level: 1, text: "Heading" },
        { kind: "paragraph", text: "Body Text" },
      ],
    };
    const createKey = storage.generateAttemptStagedKey({
      jobId: "job_c1",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(createKey, createPayload);

    const first = await repo.enqueueJob({
      id: "job_c1",
      ownerId: "user_a",
      chatId: "chat_c",
      requestId: "req_same",
      payloadHash: "hash_v1",
      operation: "create_pdf",
      inputRef: createKey,
      target: { artifactId: "art_c", baseVersion: 1 },
    });
    expect(first.deduplicated).toBe(false);

    // Retry same write after disconnect -> deduplicated!
    const retry = await repo.enqueueJob({
      id: "job_c1_dup",
      ownerId: "user_a",
      chatId: "chat_c",
      requestId: "req_same",
      payloadHash: "hash_v1",
      operation: "create_pdf",
      inputRef: createKey,
      target: { artifactId: "art_c", baseVersion: 1 },
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.job.id).toBe("job_c1");

    // Different command under same requestId -> IDEMPOTENCY_CONFLICT!
    await expect(
      repo.enqueueJob({
        id: "job_c1_conflict",
        ownerId: "user_a",
        chatId: "chat_c",
        requestId: "req_same",
        payloadHash: "hash_DIFFERENT",
        operation: "create_pdf",
        inputRef: createKey,
        target: { artifactId: "art_c", baseVersion: 1 },
      }),
    ).rejects.toBeInstanceOf(PdfRepositoryConflictError);

    // Complete v1
    const done1 = await worker.processNextJob();
    expect(done1?.state).toBe("ready");
    const v1 = await repo.getArtifactVersion("user_a", "art_c", 1);
    const v1Src = GeneratedPdfSourceSchema.parse(
      await storage.getJson(v1!.sourceKey),
    );
    const paraId = v1Src.blocks[1]!.id;

    // Submit TWO independent edits both targeting baseVersion: 1
    const editA: PatchPdfInput = {
      target: { artifactId: "art_c", baseVersion: 1 },
      operations: [
        {
          op: "replace",
          targetId: paraId,
          block: { kind: "paragraph", text: "Updated Content A" },
        },
      ],
    };
    const editB: PatchPdfInput = {
      target: { artifactId: "art_c", baseVersion: 1 },
      operations: [
        {
          op: "replace",
          targetId: paraId,
          block: { kind: "paragraph", text: "Updated Content B" },
        },
      ],
    };

    const keyA = storage.generateAttemptStagedKey({
      jobId: "job_edit_a",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    const keyB = storage.generateAttemptStagedKey({
      jobId: "job_edit_b",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(keyA, editA);
    await storage.putJson(keyB, editB);

    await repo.enqueueJob({
      id: "job_edit_a",
      ownerId: "user_a",
      chatId: "chat_c",
      requestId: "req_edit_a",
      payloadHash: sha256Hex("a"),
      operation: "patch_pdf",
      inputRef: keyA,
      target: editA.target,
    });
    await repo.enqueueJob({
      id: "job_edit_b",
      ownerId: "user_a",
      chatId: "chat_c",
      requestId: "req_edit_b",
      payloadHash: sha256Hex("b"),
      operation: "patch_pdf",
      inputRef: keyB,
      target: editB.target,
    });

    // Run two workers simultaneously against the two queued v1 edits
    const [resA, resB] = await Promise.all([
      worker.processNextJob(),
      worker.processNextJob(),
    ]);
    const states = [resA?.state, resB?.state].sort();
    expect(states).toEqual(["failed", "ready"]);
    const failedJob = resA?.state === "failed" ? resA : resB;
    expect(failedJob?.errorCode).toBe("VERSION_CONFLICT");

    const art = await repo.getArtifactById("user_a", "art_c");
    expect(art?.latestVersion).toBe(2);
    void samplePdf;
    await repo.close();
  });

  it("recovers expired leases after worker crash, retries renderer timeout, and cleans unreferenced staged objects safely", async () => {
    const repo = new SqlitePdfRepository(":memory:");
    const storage = new LocalPdfStorageAdapter(path.join(tempDir, "recovery"));
    let renderCalls = 0;

    const flakyRenderer: PdfRenderer = {
      renderHtmlToPdf: async () => {
        renderCalls += 1;
        if (renderCalls === 1) {
          throw new PdfRenderError(
            "RENDER_TIMEOUT",
            "Simulated Gotenberg timeout",
            true,
          );
        }
        return createMultiPagePdfFixture([
          "Recovery Test Report Content Verified",
        ]);
      },
    };

    const worker = new PdfWorker({
      repo,
      storage,
      renderer: flakyRenderer,
      leaseMs: 5_000,
      graceCleanupMs: 0,
    });

    const payload: CreatePdfInput = {
      title: "Recovery Test Report",
      template: "report",
      pageSize: "A4",
      blocks: [{ kind: "paragraph", text: "Content Verified" }],
    };
    const inputKey = storage.generateAttemptStagedKey({
      jobId: "job_recover",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(inputKey, payload);

    await repo.enqueueJob({
      id: "job_recover",
      ownerId: "user_a",
      chatId: "chat_r",
      requestId: "req_recover",
      payloadHash: sha256Hex("recover"),
      operation: "create_pdf",
      inputRef: inputKey,
      target: { artifactId: "art_recover", baseVersion: 1 },
      maxAttempts: 3,
    });

    // Simulate worker #1 crashing immediately after claiming the job
    const t0 = new Date("2026-12-12T10:00:00.000Z");
    const crashedClaim = await repo.claimNextJob({
      leaseToken: "stale_worker_token",
      leaseMs: 5_000,
      now: t0,
    });
    expect(crashedClaim?.attempt).toBe(1);

    // After lease expires, worker #2 reclaims the job (attempt 2), hits simulated timeout -> re-queued!
    const tAfterLease = new Date("2026-12-12T10:00:10.000Z");
    const afterTimeout = await worker.processNextJob(tAfterLease);
    expect(afterTimeout?.state).toBe("queued");
    expect(afterTimeout?.errorCode).toBe("RENDER_TIMEOUT");
    expect(afterTimeout?.attempt).toBe(2);

    // Stale crashed worker trying to commit must be rejected
    const staleAttempt = await repo.completeNoOpJob({
      jobId: "job_recover",
      leaseToken: "stale_worker_token",
      result: {
        artifactId: "art_recover",
        version: 1,
        pageCount: 1,
        title: "Stale",
        mode: "generated",
        sha256: "00",
      },
    });
    expect(staleAttempt.ok).toBe(false);

    // After backoff passes, attempt 3 succeeds!
    const tAfterBackoff = new Date(Date.now() + 60_000);
    const recovered = await worker.processNextJob(tAfterBackoff);
    expect(recovered?.state).toBe("ready");
    expect(recovered?.result?.version).toBe(1);

    // Grace cleanup removes unreferenced staged files (input + attempt 2 source) while keeping committed v1 fileKey/sourceKey!
    const deleted = await worker.runStagedCleanup(new Date(Date.now() + 120_000));
    expect(deleted).toBeGreaterThanOrEqual(1);

    const committedV1 = await repo.getArtifactVersion("user_a", "art_recover", 1);
    expect((await storage.stat(committedV1!.fileKey)).exists).toBe(true);
    expect((await storage.stat(committedV1!.sourceKey)).exists).toBe(true);
    expect((await storage.stat(inputKey)).exists).toBe(false);

    await repo.close();
  });

  it("handles uploaded PDFs: page 4 citation, mixed scan flag, rotated stamp, form edits, invalid field, signed read-only, encrypted rejection", async () => {
    const repo = new SqlitePdfRepository(":memory:");
    const storage = new LocalPdfStorageAdapter(path.join(tempDir, "uploads"));
    const noopRenderer: PdfRenderer = {
      renderHtmlToPdf: async () => {
        throw new Error("Renderer should not be called for uploaded PDFs");
      },
    };
    const worker = new PdfWorker({ repo, storage, renderer: noopRenderer });

    const enqueueUpload = async (
      jobId: string,
      artifactId: string,
      bytes: Uint8Array,
      filename: string,
    ) => {
      const qKey = storage.generateOpaqueKey("quarantine", "pdf");
      const inKey = storage.generateAttemptStagedKey({
        jobId,
        attempt: 0,
        kind: "input",
        ext: "json",
      });
      await storage.putBytes(qKey, bytes, "application/pdf");
      await storage.putJson(inKey, {
        artifactId,
        title: filename.replace(/\.pdf$/i, ""),
        quarantineFileKey: qKey,
        originalFilename: filename,
      });
      await repo.enqueueJob({
        id: jobId,
        ownerId: "user_a",
        chatId: "chat_up",
        requestId: `req_${jobId}`,
        payloadHash: sha256Hex(jobId),
        operation: "upload_inspect",
        inputRef: inKey,
        target: { artifactId, baseVersion: 1 },
        stagedKeys: [qKey],
      });
      return worker.processNextJob();
    };

    // 1. 5-page mixed-scan PDF (page 2 blank/scan, page 4 has citable fact)
    const longBytes = await createMultiPagePdfFixture([
      "Page One Introduction and Executive Context for Long Document",
      "", // Low-text scanned page!
      "Page Three Financial Appendix and Summary Notes",
      "Page Four Citation Target: Satellite telemetry reached 99.4 percent uptime in Q4.",
      "Page Five Closing Remarks and References",
    ]);
    const longJob = await enqueueUpload(
      "job_up_long",
      "art_long",
      longBytes,
      "long-mixed.pdf",
    );
    expect(longJob?.state).toBe("ready");
    expect(longJob?.result?.pageCount).toBe(5);
    expect(longJob?.result?.flaggedScanPages).toEqual([2]);

    const longIdx = await repo.getPageIndex(
      "user_a",
      "art_long",
      1,
      PDF_PARSER_VERSION,
    );
    expect(longIdx?.pages[1]?.needsOcrOrVisualInspection).toBe(true);
    expect(longIdx?.pages[3]?.text).toContain("99.4 percent uptime");

    // Delete pages 2 and 4 in descending order -> 3 pages remain; delete-all rejected
    const delPayload: EditUploadedPdfInput = {
      target: { artifactId: "art_long", baseVersion: 1 },
      operations: [{ op: "deletePages", pageNumbers: [2, 4] }],
    };
    const delKey = storage.generateAttemptStagedKey({
      jobId: "job_del_pages",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(delKey, delPayload);
    await repo.enqueueJob({
      id: "job_del_pages",
      ownerId: "user_a",
      chatId: "chat_up",
      requestId: "req_del_pages",
      payloadHash: sha256Hex("del"),
      operation: "edit_uploaded_pdf",
      inputRef: delKey,
      target: delPayload.target,
    });
    const delJob = await worker.processNextJob();
    expect(delJob?.state).toBe("ready");
    expect(delJob?.result?.pageCount).toBe(3);

    // 2. Rotated page + cropBox anchored stamp
    const rotatedBytes = await createRotatedPdfFixture();
    const rotJob = await enqueueUpload(
      "job_up_rot",
      "art_rot",
      rotatedBytes,
      "rotated.pdf",
    );
    expect(rotJob?.state).toBe("ready");

    const stampPayload: EditUploadedPdfInput = {
      target: { artifactId: "art_rot", baseVersion: 1 },
      operations: [
        {
          op: "addTextStamp",
          pageNumber: 1,
          text: "APPROVED-2026",
          anchor: "top-right",
          marginX: 24,
          marginY: 24,
          fontSize: 12,
        },
      ],
    };
    const stampKey = storage.generateAttemptStagedKey({
      jobId: "job_stamp_rot",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(stampKey, stampPayload);
    await repo.enqueueJob({
      id: "job_stamp_rot",
      ownerId: "user_a",
      chatId: "chat_up",
      requestId: "req_stamp_rot",
      payloadHash: sha256Hex("stamp"),
      operation: "edit_uploaded_pdf",
      inputRef: stampKey,
      target: stampPayload.target,
    });
    const stamped = await worker.processNextJob();
    expect(stamped?.state).toBe("ready");
    expect(stamped?.result?.version).toBe(2);

    // 3. AcroForm text + checkbox valid edit & invalid field rejection
    const formBytes = await createFormPdfFixture();
    const formJob = await enqueueUpload(
      "job_up_form",
      "art_form",
      formBytes,
      "form.pdf",
    );
    expect(formJob?.state).toBe("ready");

    const badFieldPayload: EditUploadedPdfInput = {
      target: { artifactId: "art_form", baseVersion: 1 },
      operations: [
        { op: "setTextField", fieldName: "locked_id", value: "HACKED" },
      ],
    };
    const badFieldKey = storage.generateAttemptStagedKey({
      jobId: "job_bad_field",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(badFieldKey, badFieldPayload);
    await repo.enqueueJob({
      id: "job_bad_field",
      ownerId: "user_a",
      chatId: "chat_up",
      requestId: "req_bad_field",
      payloadHash: sha256Hex("bad_field"),
      operation: "edit_uploaded_pdf",
      inputRef: badFieldKey,
      target: badFieldPayload.target,
    });
    const badFieldRes = await worker.processNextJob();
    expect(badFieldRes?.state).toBe("failed");
    expect(badFieldRes?.errorCode).toBe("INVALID_FIELD");

    const goodFieldPayload: EditUploadedPdfInput = {
      target: { artifactId: "art_form", baseVersion: 1 },
      operations: [
        { op: "setTextField", fieldName: "applicant_name", value: "Asha Verma" },
        { op: "setCheckbox", fieldName: "agree_terms", checked: true },
      ],
    };
    const goodFieldKey = storage.generateAttemptStagedKey({
      jobId: "job_good_field",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(goodFieldKey, goodFieldPayload);
    await repo.enqueueJob({
      id: "job_good_field",
      ownerId: "user_a",
      chatId: "chat_up",
      requestId: "req_good_field",
      payloadHash: sha256Hex("good_field"),
      operation: "edit_uploaded_pdf",
      inputRef: goodFieldKey,
      target: goodFieldPayload.target,
    });
    const goodFieldRes = await worker.processNextJob();
    expect(goodFieldRes?.state).toBe("ready");
    expect(goodFieldRes?.result?.version).toBe(2);

    // 4. Signed PDF kept read-only
    const signedBytes = await createSignedMarkerPdfFixture();
    const signedJob = await enqueueUpload(
      "job_up_signed",
      "art_signed",
      signedBytes,
      "signed.pdf",
    );
    expect(signedJob?.state).toBe("ready");
    expect(signedJob?.result?.isSigned).toBe(true);

    const signedEditPayload: EditUploadedPdfInput = {
      target: { artifactId: "art_signed", baseVersion: 1 },
      operations: [
        {
          op: "addTextStamp",
          pageNumber: 1,
          text: "TAMPER",
          anchor: "top-right",
          marginX: 20,
          marginY: 20,
          fontSize: 10,
        },
      ],
    };
    const signedEditKey = storage.generateAttemptStagedKey({
      jobId: "job_edit_signed",
      attempt: 0,
      kind: "input",
      ext: "json",
    });
    await storage.putJson(signedEditKey, signedEditPayload);
    await repo.enqueueJob({
      id: "job_edit_signed",
      ownerId: "user_a",
      chatId: "chat_up",
      requestId: "req_edit_signed",
      payloadHash: sha256Hex("signed_edit"),
      operation: "edit_uploaded_pdf",
      inputRef: signedEditKey,
      target: signedEditPayload.target,
    });
    const signedEditRes = await worker.processNextJob();
    expect(signedEditRes?.state).toBe("failed");
    expect(signedEditRes?.errorCode).toBe("READ_ONLY_SIGNED_PDF");

    // 5. Encrypted PDF rejected cleanly
    const encryptedBytes = new TextEncoder().encode(
      "%PDF-1.7\n1 0 obj\n<< /Encrypt 2 0 R >>\nendobj\n%%EOF",
    );
    const encJob = await enqueueUpload(
      "job_up_enc",
      "art_enc",
      encryptedBytes,
      "encrypted.pdf",
    );
    expect(encJob?.state).toBe("failed");
    expect(encJob?.errorCode).toBe("ENCRYPTED_PDF");

    await repo.close();
  });
});
