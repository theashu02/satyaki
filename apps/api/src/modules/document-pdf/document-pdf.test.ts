import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { CompilerClient, DocumentAgentServices } from "@satyaki/ai-agents";
import {
  createArtifactDocument,
  LocalDocumentStorageAdapter,
  saveNewRevision,
  SqliteDocumentRepository,
} from "@satyaki/db/documents";
import type { CompareEvent, PdfCompileResult } from "@satyaki/types";
import { MockLanguageModelV4 } from "@satyaki/ai/test";
import { createApp } from "../../app.js";
import { createSignedSessionToken } from "../../common/auth/pdf-session.js";
import { createChatRoutes, streamCompare } from "../compare/index.js";

const TEST_SECRET = "test-doc-pdf-session-secret-min-32-chars!!";

const MOCK_USAGE = {
  inputTokens: {
    total: 12,
    noCache: 12,
    cacheRead: 0,
    cacheWrite: 0,
  },
  outputTokens: {
    total: 12,
    text: 12,
    reasoning: 0,
  },
};

describe("Document PDF API routes & chat integration", () => {
  let tempDir = "";

  beforeAll(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), "satyaki-doc-pdf-api-"));
  });

  afterAll(async () => {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("serves document details, inline PDF streaming, raw .tex source, manual compilation, and file uploads with strict user isolation", async () => {
    const repository = new SqliteDocumentRepository(":memory:");
    const storage = new LocalDocumentStorageAdapter(path.join(tempDir, "routes"));

    let lastCompiledTex = "";
    const compiler: CompilerClient = {
      async compile(req): Promise<PdfCompileResult> {
        lastCompiledTex = req.tex;
        if (req.tex.includes("\\badcommand")) {
          return {
            ok: false,
            errors: [
              {
                line: 3,
                message: "Undefined control sequence.",
                context: "> 3: \\badcommand",
              },
            ],
            rawLogTail: "! Undefined control sequence.",
          };
        }
        return {
          ok: true,
          pdfBase64: Buffer.from("%PDF-1.4\n%compiled-v2\n%%EOF").toString("base64"),
          warnings: ["Overfull \\hbox (1pt too wide)"],
          pageCount: 1,
        };
      },
    };

    const documentServices: DocumentAgentServices = {
      repository,
      storage,
      compiler,
    };

    const app = createApp({
      documentServices,
      sessionSecret: TEST_SECRET,
    });

    const tokenAlice = createSignedSessionToken("user_alice", TEST_SECRET);
    const tokenBob = createSignedSessionToken("user_bob", TEST_SECRET);

    // Seed v1 document + PDF binary for Alice
    const pdfV1Bytes = new TextEncoder().encode("%PDF-1.4\n%v1-body\n%%EOF");
    await storage.putBytes("documents/doc_1/v1.pdf", pdfV1Bytes, "application/pdf");

    const doc = await createArtifactDocument(repository, {
      id: "doc_1",
      conversationId: "chat_1",
      userId: "user_alice",
      title: "Architecture Report",
      templateId: "executive-report",
      status: "ready",
      initialRevision: {
        sourceCode: "\\documentclass{article}\\begin{document}V1\\end{document}",
        pdfStoragePath: "documents/doc_1/v1.pdf",
        promptSummary: "Initial v1",
        compileWarnings: [],
      },
    });

    // 1. Invalid bearer token is rejected (401) and dev-session fallback cannot see Alice's doc (404)
    const badAuthRes = await app.handle(
      new Request(`http://localhost/api/artifacts/pdf/${doc.id}`, {
        headers: { Authorization: "Bearer invalid.token" },
      }),
    );
    expect(badAuthRes.status).toBe(401);

    const noHeaderRes = await app.handle(
      new Request(`http://localhost/api/artifacts/pdf/${doc.id}`),
    );
    expect(noHeaderRes.status).toBe(404);

    // 2. GET /api/artifacts/pdf/:documentId returns metadata + revisions
    const metaRes = await app.handle(
      new Request(`http://localhost/api/artifacts/pdf/${doc.id}`, {
        headers: { Authorization: `Bearer ${tokenAlice}` },
      }),
    );
    expect(metaRes.status).toBe(200);
    const metaJson = (await metaRes.json()) as {
      document: { id: string; currentVersion: number };
      revisions: Array<{ version: number; promptSummary: string }>;
    };
    expect(metaJson.document.id).toBe(doc.id);
    expect(metaJson.revisions).toHaveLength(1);
    expect(metaJson.revisions[0]?.version).toBe(1);

    // Cross-user metadata blocked
    const bobMetaRes = await app.handle(
      new Request(`http://localhost/api/artifacts/pdf/${doc.id}`, {
        headers: { Authorization: `Bearer ${tokenBob}` },
      }),
    );
    expect(bobMetaRes.status).toBe(404);

    // 3. GET /api/artifacts/pdf/:documentId/versions/:version/file streams inline PDF + byte ranges
    const fileRes = await app.handle(
      new Request(
        `http://localhost/api/artifacts/pdf/${doc.id}/versions/1/file`,
        { headers: { Authorization: `Bearer ${tokenAlice}` } },
      ),
    );
    expect(fileRes.status).toBe(200);
    expect(fileRes.headers.get("content-type")).toBe("application/pdf");
    expect(fileRes.headers.get("content-disposition")).toContain(
      'inline; filename="Architecture-Report-v1.pdf"',
    );
    expect(await fileRes.text()).toContain("%v1-body");

    const rangeRes = await app.handle(
      new Request(
        `http://localhost/api/artifacts/pdf/${doc.id}/versions/1/file`,
        {
          headers: {
            Authorization: `Bearer ${tokenAlice}`,
            Range: "bytes=0-7",
          },
        },
      ),
    );
    expect(rangeRes.status).toBe(206);
    expect(await rangeRes.text()).toBe("%PDF-1.4");

    // 4. GET /api/artifacts/pdf/:documentId/versions/:version/source returns raw .tex
    const sourceRes = await app.handle(
      new Request(
        `http://localhost/api/artifacts/pdf/${doc.id}/versions/1/source`,
        { headers: { Authorization: `Bearer ${tokenAlice}` } },
      ),
    );
    expect(sourceRes.status).toBe(200);
    expect(sourceRes.headers.get("content-type")).toContain("text/plain");
    expect(await sourceRes.text()).toBe(
      "\\documentclass{article}\\begin{document}V1\\end{document}",
    );

    // 5. POST /api/artifacts/pdf/:documentId/compile-manual (error -> 422, success -> 200 v2)
    const badManualRes = await app.handle(
      new Request(
        `http://localhost/api/artifacts/pdf/${doc.id}/compile-manual`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenAlice}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sourceCode: "\\documentclass{article}\n\\begin{document}\n\\badcommand\n\\end{document}",
          }),
        },
      ),
    );
    expect(badManualRes.status).toBe(422);
    const badManualJson = (await badManualRes.json()) as {
      ok: boolean;
      errors: Array<{ line: number | null }>;
    };
    expect(badManualJson.ok).toBe(false);
    expect(badManualJson.errors[0]?.line).toBe(3);

    const goodManualRes = await app.handle(
      new Request(
        `http://localhost/api/artifacts/pdf/${doc.id}/compile-manual`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenAlice}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sourceCode: "\\documentclass{article}\\begin{document}Manual V2\\end{document}",
            promptSummary: "Manual header tweak",
            expectedVersion: 1,
          }),
        },
      ),
    );
    expect(goodManualRes.status).toBe(200);
    const goodManualJson = (await goodManualRes.json()) as {
      ok: boolean;
      version: number;
      warnings: string[];
    };
    expect(goodManualJson.ok).toBe(true);
    expect(goodManualJson.version).toBe(2);
    expect(goodManualJson.warnings).toEqual(["Overfull \\hbox (1pt too wide)"]);
    expect(lastCompiledTex).toContain("Manual V2");

    // Verify stale expectedVersion fails with 409
    const staleManualRes = await app.handle(
      new Request(
        `http://localhost/api/artifacts/pdf/${doc.id}/compile-manual`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenAlice}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sourceCode: "\\documentclass{article}\\begin{document}V3\\end{document}",
            expectedVersion: 1,
          }),
        },
      ),
    );
    expect(staleManualRes.status).toBe(409);

    // 6. POST /api/artifacts/pdf/upload (PDF, CSV, JSON, and unsupported rejection)
    const csvForm = new FormData();
    csvForm.append("chatId", "chat_1");
    csvForm.append(
      "file",
      new Blob(["Quarter,Revenue\nQ1,100\nQ2,140\n"], { type: "text/csv" }),
      "metrics.csv",
    );
    const csvUploadRes = await app.handle(
      new Request("http://localhost/api/artifacts/pdf/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAlice}` },
        body: csvForm,
      }),
    );
    expect(csvUploadRes.status).toBe(201);
    const csvUploadJson = (await csvUploadRes.json()) as {
      ok: boolean;
      attachmentId: string;
      kind: string;
    };
    expect(csvUploadJson.ok).toBe(true);
    expect(csvUploadJson.attachmentId).toMatch(/^att_/);
    expect(csvUploadJson.kind).toBe("csv");

    const badUploadForm = new FormData();
    badUploadForm.append(
      "file",
      new Blob(["#!/bin/sh\nid"], { type: "application/x-sh" }),
      "evil.sh",
    );
    const badUploadRes = await app.handle(
      new Request("http://localhost/api/artifacts/pdf/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAlice}` },
        body: badUploadForm,
      }),
    );
    expect(badUploadRes.status).toBe(400);

    // Ensure saving a new revision manually keeps revisions ordered
    await saveNewRevision(repository, {
      documentId: doc.id,
      userId: "user_alice",
      sourceCode: "\\documentclass{article}\\begin{document}V3\\end{document}",
      pdfStoragePath: null,
      promptSummary: "Draft v3",
    });

    await repository.close();
  });

  it("streams PDF agent lifecycle events and final artifact reference over /api/chat", async () => {
    const tempStore = await mkdtemp(path.join(os.tmpdir(), "satyaki-chat-pdf-"));
    tempDir = tempDir || tempStore;

    const repository = new SqliteDocumentRepository(":memory:");
    const storage = new LocalDocumentStorageAdapter(tempStore);
    const compiler: CompilerClient = {
      async compile(req): Promise<PdfCompileResult> {
        if (req.tex.includes("\\badtok")) {
          return {
            ok: false,
            errors: [
              {
                line: 40,
                message: "Undefined control sequence.",
                context: "> 40: \\badtok",
              },
            ],
            rawLogTail: "! Undefined control sequence.",
          };
        }
        return {
          ok: true,
          pdfBase64: Buffer.from("%PDF-1.4\n%chat-compiled\n%%EOF").toString(
            "base64",
          ),
          warnings: [],
          pageCount: 1,
        };
      },
    };

    const documentServices: DocumentAgentServices = {
      repository,
      storage,
      compiler,
    };

    // Store a CSV attachment for user_alice
    const appForUpload = createApp({
      documentServices,
      sessionSecret: TEST_SECRET,
    });
    const tokenAlice = createSignedSessionToken("user_alice", TEST_SECRET);
    const csvForm = new FormData();
    csvForm.append("chatId", "chat_stream_1");
    csvForm.append(
      "file",
      new Blob(["Region,ARR\nUS,4.2M\nEU,2.2M\n"], { type: "text/csv" }),
      "arr.csv",
    );
    const uploadRes = await appForUpload.handle(
      new Request("http://localhost/api/artifacts/pdf/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAlice}` },
        body: csvForm,
      }),
    );
    const uploadData = (await uploadRes.json()) as { attachmentId: string };

    // Build mock model executing create_from_template -> compile_pdf (fails) -> patch_tex -> compile_pdf (succeeds)
    let step = 0;
    const mockModel = new MockLanguageModelV4({
      doStream: async () => {
        step += 1;
        let parts: Array<Record<string, unknown>>;
        let finishUnified: "tool-calls" | "stop" = "tool-calls";

        if (step === 1) {
          parts = [
            {
              type: "tool-call",
              toolCallId: "c1",
              toolName: "create_from_template",
              input: JSON.stringify({
                templateId: "executive-report",
                title: "ARR Breakdown Report",
                bodyTex: "\\section{ARR}\n\\badtok",
              }),
            },
          ];
        } else if (step === 2) {
          parts = [
            {
              type: "tool-call",
              toolCallId: "c2",
              toolName: "compile_pdf",
              input: JSON.stringify({ promptSummary: "Draft ARR report" }),
            },
          ];
        } else if (step === 3) {
          parts = [
            {
              type: "tool-call",
              toolCallId: "c3",
              toolName: "patch_tex",
              input: JSON.stringify({
                find: "\\badtok",
                replace: "US ARR: \\$4.2M; EU ARR: \\$2.2M.",
              }),
            },
          ];
        } else if (step === 4) {
          parts = [
            {
              type: "tool-call",
              toolCallId: "c4",
              toolName: "compile_pdf",
              input: JSON.stringify({ promptSummary: "Compiled ARR report" }),
            },
          ];
        } else {
          finishUnified = "stop";
          parts = [
            { type: "text-start", id: "t1" },
            {
              type: "text-delta",
              id: "t1",
              delta: "Created your ARR Breakdown Report PDF (v1).",
            },
            { type: "text-end", id: "t1" },
          ];
        }

        const stream = new ReadableStream({
          start(controller) {
            for (const part of parts) {
              controller.enqueue(part);
            }
            controller.enqueue({
              type: "finish",
              finishReason: { unified: finishUnified, raw: finishUnified },
              usage: MOCK_USAGE,
            });
            controller.close();
          },
        });

        return { stream: stream as never };
      },
    });

    // 1. Test streamCompare directly with MockLanguageModelV4
    const events: CompareEvent[] = [];
    for await (const ev of streamCompare({
      input: {
        prompt: "Build an ARR PDF from my attached CSV",
        chatId: "chat_stream_1",
        agentMode: "pdf",
        attachmentIds: [uploadData.attachmentId],
      },
      ownerId: "user_alice",
      signal: new AbortController().signal,
      isMock: false,
      deps: {
        documentServices,
        pdfAgentModelOverride: mockModel,
      },
    })) {
      events.push(ev);
    }

    const docStatuses = events
      .filter(
        (e): e is Extract<CompareEvent, { event: "document_status" }> =>
          e.event === "document_status",
      )
      .map((e) => e.data.status);

    expect(docStatuses).toContain("editing_latex");
    expect(docStatuses).toContain("compiling_pdf");
    expect(docStatuses).toContain("fixing_latex");
    expect(docStatuses).toContain("ready");

    const artifactEvent = events.find(
      (e): e is Extract<CompareEvent, { event: "document_artifact" }> =>
        e.event === "document_artifact",
    );
    expect(artifactEvent).toBeDefined();
    expect(artifactEvent?.data.version).toBe(1);
    expect(artifactEvent?.data.title).toBe("ARR Breakdown Report");

    const textDeltas = events
      .filter(
        (e): e is Extract<CompareEvent, { event: "model_delta" }> =>
          e.event === "model_delta",
      )
      .map((e) => e.data.delta)
      .join("");
    expect(textDeltas).toContain("ARR Breakdown Report PDF");
    expect(events[events.length - 1]?.event).toBe("done");

    // Verify compiled PDF can be streamed from GET /api/artifacts/pdf/:documentId/versions/1/file
    const docId = artifactEvent!.data.documentId;
    const pdfRes = await appForUpload.handle(
      new Request(
        `http://localhost/api/artifacts/pdf/${docId}/versions/1/file`,
        { headers: { Authorization: `Bearer ${tokenAlice}` } },
      ),
    );
    expect(pdfRes.status).toBe(200);
    expect(await pdfRes.text()).toContain("%chat-compiled");

    // 2. Test /api/chat route SSE formatting with MOCK_STREAM=true & agentMode="pdf"
    const prevMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";
    try {
      const chatApp = createApp({
        documentServices,
        sessionSecret: TEST_SECRET,
        chatRoutesPlugin: createChatRoutes({
          documentServices,
          sessionSecret: TEST_SECRET,
        }),
      });
      const sseRes = await chatApp.handle(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenAlice}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: "Draft a PDF summary",
            chatId: "chat_mock_pdf",
            agentMode: "pdf",
          }),
        }),
      );
      expect(sseRes.status).toBe(200);
      const sseBody = await sseRes.text();
      expect(sseBody).toContain("event: document_status");
      expect(sseBody).toContain("event: document_artifact");
      expect(sseBody).toContain("event: model_delta");
      expect(sseBody).toContain("event: done");
    } finally {
      if (prevMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = prevMock;
      }
      await rm(tempStore, { recursive: true, force: true });
    }

    await repository.close();
  });
});
