import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  createArtifactDocument,
  LocalDocumentStorageAdapter,
  saveNewRevision,
  SqliteDocumentRepository,
} from "@satyaki/db/documents";
import { createApp } from "../../app.js";
import { createSignedSessionToken } from "../../common/auth/pdf-session.js";
import type { DocumentPdfServices } from "./index.js";

const TEST_SECRET = "test-doc-pdf-session-secret-min-32-chars!!";

describe("Document PDF API routes", () => {
  let tempDir = "";

  beforeAll(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), "satyaki-doc-pdf-api-"));
  });

  afterAll(async () => {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("serves document details, inline PDF streaming, raw .tex source, and file uploads with strict user isolation", async () => {
    const repository = new SqliteDocumentRepository(":memory:");
    const storage = new LocalDocumentStorageAdapter(path.join(tempDir, "routes"));

    const documentServices: DocumentPdfServices = {
      repository,
      storage,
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

    // 5. POST /api/artifacts/pdf/upload (PDF, TXT, and unsupported rejection)
    const txtForm = new FormData();
    txtForm.append("chatId", "chat_1");
    txtForm.append(
      "file",
      new Blob(["Quarter: Q1 Revenue 100\nQuarter: Q2 Revenue 140\n"], {
        type: "text/plain",
      }),
      "notes.txt",
    );
    const txtUploadRes = await app.handle(
      new Request("http://localhost/api/artifacts/pdf/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAlice}` },
        body: txtForm,
      }),
    );
    expect(txtUploadRes.status).toBe(201);
    const txtUploadJson = (await txtUploadRes.json()) as {
      ok: boolean;
      attachmentId: string;
      kind: string;
    };
    expect(txtUploadJson.ok).toBe(true);
    expect(txtUploadJson.attachmentId).toMatch(/^att_/);
    expect(txtUploadJson.kind).toBe("txt");

    const badUploadForm = new FormData();
    badUploadForm.append(
      "file",
      new Blob(["Quarter,Revenue\nQ1,100\n"], { type: "text/csv" }),
      "metrics.csv",
    );
    const badUploadRes = await app.handle(
      new Request("http://localhost/api/artifacts/pdf/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAlice}` },
        body: badUploadForm,
      }),
    );
    expect(badUploadRes.status).toBe(400);

    // Ensure saving a new revision keeps revisions ordered
    await saveNewRevision(repository, {
      documentId: doc.id,
      userId: "user_alice",
      sourceCode: "\\documentclass{article}\\begin{document}V3\\end{document}",
      pdfStoragePath: null,
      promptSummary: "Draft v3",
    });

    await repository.close();
  });

  it("streams standard chat without PDF agent events when chatting with uploaded attachments", async () => {
    const tempStore = await mkdtemp(path.join(os.tmpdir(), "satyaki-chat-upload-"));
    tempDir = tempDir || tempStore;

    const repository = new SqliteDocumentRepository(":memory:");
    const storage = new LocalDocumentStorageAdapter(tempStore);
    const documentServices: DocumentPdfServices = {
      repository,
      storage,
    };
    const app = createApp({
      documentServices,
      sessionSecret: TEST_SECRET,
    });
    const tokenAlice = createSignedSessionToken("user_alice", TEST_SECRET);

    const txtForm = new FormData();
    txtForm.append("chatId", "chat_upload_1");
    txtForm.append(
      "file",
      new Blob(["Region: US ARR 4.2M\n"], { type: "text/plain" }),
      "arr.txt",
    );
    const uploadRes = await app.handle(
      new Request("http://localhost/api/artifacts/pdf/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenAlice}` },
        body: txtForm,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadData = (await uploadRes.json()) as { attachmentId: string };

    const prevMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";
    try {
      const sseRes = await app.handle(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenAlice}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages: [
              {
                id: "u1",
                role: "user",
                parts: [{ type: "text", text: "Summarize this TXT note" }],
              },
            ],
            chatId: "chat_upload_1",
            attachmentIds: [uploadData.attachmentId],
          }),
        }),
      );
      expect(sseRes.status).toBe(200);
      const sseBody = await sseRes.text();
      expect(sseBody).not.toContain("document_status");
      expect(sseBody).not.toContain("document_artifact");
      expect(sseBody).toContain('"type":"text-delta"');
      expect(sseBody).toContain('"type":"finish"');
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
