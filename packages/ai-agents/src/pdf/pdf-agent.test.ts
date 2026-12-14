import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  LocalDocumentStorageAdapter,
  SqliteDocumentRepository,
} from "@satyaki/db/documents";
import type { DocumentAgentToolStatus, PdfCompileResult } from "@satyaki/types";
import { MockLanguageModelV4 } from "ai/test";
import {
  buildPdfAgentSystemPrompt,
  createPdfAgent,
  extractPdfStructure,
  pdfAgentTools,
  type CompilerClient,
  type CompilerCompileRequest,
} from "../index.js";

function createMinimalTextPdf(text: string): Uint8Array {
  const safeText = text.replace(/[()\\]/g, "\\$&");
  const contentStream = `BT /F1 12 Tf 50 750 Td (${safeText}) Tj ET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(contentStream, "latin1")} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += obj;
  }

  const xrefStart = Buffer.byteLength(body, "latin1");
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new TextEncoder().encode(body + xref + trailer);
}

async function execTool<TInput, TOutput>(
  toolObj: { execute?: (input: TInput, opts: unknown) => Promise<TOutput> },
  input: TInput,
): Promise<TOutput> {
  if (!toolObj.execute) throw new Error("Tool has no execute function");
  return toolObj.execute(input, {
    toolCallId: "tc_test",
    messages: [],
    abortSignal: new AbortController().signal,
  });
}

const EMPTY_USAGE = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: 0,
    cacheWrite: 0,
  },
  outputTokens: {
    total: 10,
    text: 10,
    reasoning: 0,
  },
};

describe("PDF AI Agent, Tools & Prompt", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        await rm(dir, { recursive: true, force: true });
      }
    }
  });

  it("builds strict LuaLaTeX system prompt with dynamic template macros and golden snippet", () => {
    const prompt = buildPdfAgentSystemPrompt();

    expect(prompt).toContain("LuaLaTeX");
    expect(prompt).toContain("latexmk");
    expect(prompt).toContain("--no-shell-escape");
    expect(prompt).toContain("Never output raw LaTeX in chat text");
    expect(prompt).toContain("\\write18");
    expect(prompt).toContain("\\directlua");
    expect(prompt).toContain("\\autoref");
    expect(prompt).toContain("Escape `%`, `$`, `&`, `#`, and `_`");
    expect(prompt).toContain("create_from_template");
    expect(prompt).toContain("\\documentclass");
    expect(prompt).toContain("format_data_table");
    expect(prompt).toContain("read_tex");
    expect(prompt).toContain("patch_tex");
    expect(prompt).toContain("compile_pdf");
    expect(prompt).toContain("3 compile attempts");
    expect(prompt).toContain("\\calloutBox[Key Finding]");
    expect(prompt).toContain("executive-report");
    expect(prompt).toContain("invoice");
    expect(prompt).toContain("proposal");
    expect(prompt).toContain("interactive-form");
    expect(prompt).toContain("\\invoiceTotals");
    expect(prompt).toContain("\\TextField");
  });

  it("executes create_from_template, format_data_table, compile_pdf, read_tex, and patch_tex end-to-end", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "satyaki-pdf-tools-"));
    tempDirs.push(tempDir);

    const repository = new SqliteDocumentRepository(":memory:");
    const storage = new LocalDocumentStorageAdapter(path.join(tempDir, "store"));
    const statuses: DocumentAgentToolStatus[] = [];

    const compiledTexLog: string[] = [];
    const compiler: CompilerClient = {
      async compile(req: CompilerCompileRequest): Promise<PdfCompileResult> {
        compiledTexLog.push(req.tex);
        return {
          ok: true,
          pdfBase64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
          warnings: ["Overfull \\hbox (2pt too wide)"],
          pageCount: 1,
        };
      },
    };

    const bundle = pdfAgentTools({
      context: {
        conversationId: "conv_tools",
        userId: "user_alice",
        onStatus: (s) => statuses.push(s),
      },
      services: { repository, storage, compiler },
    });

    // Rejects \documentclass inside bodyTex
    const badCreate = (await execTool(
      bundle.tools.create_from_template as never,
      {
        templateId: "executive-report",
        title: "Test Report",
        bodyTex: "\\documentclass{article}\\begin{document}Hi\\end{document}",
      },
    )) as { ok: boolean; error?: string };
    expect(badCreate.ok).toBe(false);

    // format_data_table produces escaped booktabs table
    const tableRes = (await execTool(
      bundle.tools.format_data_table as never,
      {
        headers: ["Metric", "Value"],
        rows: [["Margin %", "42%"]],
        caption: "Summary & Metrics",
      },
    )) as { ok: boolean; latex: string };
    expect(tableRes.ok).toBe(true);
    expect(tableRes.latex).toContain("Margin \\% & 42\\% \\\\");

    // create_from_template + compile_pdf saves v1 in DB and .data/store
    const created = (await execTool(
      bundle.tools.create_from_template as never,
      {
        templateId: "executive-report",
        title: "Q4 Report",
        bodyTex: `\\section{Overview}\nInitial summary.\n\n${tableRes.latex}`,
      },
    )) as { ok: boolean; templateId: string };
    expect(created.ok).toBe(true);

    const compiledV1 = (await execTool(bundle.tools.compile_pdf as never, {
      promptSummary: "Initial Q4 report",
    })) as { ok: boolean; version: number; documentId: string; warnings: string[] };
    expect(compiledV1.ok).toBe(true);
    expect(compiledV1.version).toBe(1);
    expect(compiledV1.warnings).toEqual(["Overfull \\hbox (2pt too wide)"]);
    expect(bundle.state.savedRevision?.pdfStoragePath).toBeTruthy();

    const storedBytes = await storage.getBytes(
      bundle.state.savedRevision!.pdfStoragePath!,
    );
    expect(new TextDecoder().decode(storedBytes)).toBe("%PDF-1.4\n%%EOF");

    // Fresh turn loading existing document enforces read_tex before patch_tex
    const editBundle = pdfAgentTools({
      context: {
        documentId: compiledV1.documentId,
        conversationId: "conv_tools",
        userId: "user_alice",
        onStatus: (s) => statuses.push(s),
      },
      services: { repository, storage, compiler },
    });

    const unreadPatch = (await execTool(editBundle.tools.patch_tex as never, {
      find: "Initial summary.",
      replace: "Updated summary.",
    })) as { ok: boolean; error?: string };
    expect(unreadPatch.ok).toBe(false);

    const readOut = (await execTool(editBundle.tools.read_tex as never, {
      startLine: 1,
      endLine: 120,
    })) as { ok: boolean; content: string; version: number };
    expect(readOut.ok).toBe(true);
    expect(readOut.version).toBe(1);
    expect(readOut.content).toContain("1: \\documentclass");

    const patched = (await execTool(editBundle.tools.patch_tex as never, {
      find: "Initial summary.",
      replace: "Updated Q4 summary.",
      promptSummary: "Update overview text",
    })) as { ok: boolean };
    expect(patched.ok).toBe(true);

    const compiledV2 = (await execTool(editBundle.tools.compile_pdf as never, {
      promptSummary: "Update overview text",
    })) as { ok: boolean; version: number };
    expect(compiledV2.ok).toBe(true);
    expect(compiledV2.version).toBe(2);
    expect(compiledTexLog[1]).toContain("Updated Q4 summary.");
    expect(statuses).toContain("reading_source");
    expect(statuses).toContain("editing_latex");
    expect(statuses).toContain("compiling_pdf");
    expect(statuses).toContain("ready");

    await repository.close();
  });

  it("extracts text and structure from an uploaded PDF via unpdf", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "satyaki-pdf-extract-"));
    tempDirs.push(tempDir);

    const repository = new SqliteDocumentRepository(":memory:");
    const storage = new LocalDocumentStorageAdapter(path.join(tempDir, "store"));
    const samplePdf = createMinimalTextPdf("Quarterly Revenue Report 2026");

    await storage.putBytes("uploads/sample.pdf", samplePdf, "application/pdf");

    const extractedDirect = await extractPdfStructure(samplePdf);
    expect(extractedDirect.pageCount).toBe(1);
    expect(extractedDirect.extractedText).toContain("Quarterly Revenue Report 2026");

    const bundle = pdfAgentTools({
      context: {
        conversationId: "conv_extract",
        userId: "user_alice",
      },
      services: {
        repository,
        storage,
        compiler: {
          async compile() {
            return { ok: true, pdfBase64: "", warnings: [] };
          },
        },
      },
    });

    const toolRes = (await execTool(
      bundle.tools.extract_uploaded_pdf as never,
      { storageKey: "uploads/sample.pdf" },
    )) as { ok: boolean; pageCount: number; extractedText: string };
    expect(toolRes.ok).toBe(true);
    expect(toolRes.pageCount).toBe(1);
    expect(toolRes.extractedText).toContain("Quarterly Revenue Report 2026");

    await repository.close();
  });

  it("runs a self-healing compile-fix loop and hard-caps compile retries at 3", async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), "satyaki-pdf-agent-"));
    tempDirs.push(tempDir);

    const repository = new SqliteDocumentRepository(":memory:");
    const storage = new LocalDocumentStorageAdapter(path.join(tempDir, "store"));

    // 1. Self-healing run: compile #1 fails -> patch_tex fixes -> compile #2 succeeds
    let compileCallCount = 0;
    const healingCompiler: CompilerClient = {
      async compile(req): Promise<PdfCompileResult> {
        compileCallCount += 1;
        if (req.tex.includes("\\badmacro")) {
          return {
            ok: false,
            errors: [
              {
                line: 40,
                message: "Undefined control sequence.",
                context: "> 40: \\badmacro",
              },
            ],
            rawLogTail: "! Undefined control sequence.",
          };
        }
        return {
          ok: true,
          pdfBase64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
          warnings: [],
          pageCount: 1,
        };
      },
    };

    let step = 0;
    const healingModel = new MockLanguageModelV4({
      doGenerate: async () => {
        step += 1;
        if (step === 1) {
          return {
            content: [
              {
                type: "tool-call",
                toolCallId: "call_1",
                toolName: "create_from_template",
                input: JSON.stringify({
                  templateId: "executive-report",
                  title: "Self-Healing Report",
                  bodyTex: "\\section{Intro}\n\\badmacro",
                }),
              },
            ],
            finishReason: { unified: "tool-calls", raw: "tool_calls" },
            usage: EMPTY_USAGE,
            warnings: [],
          };
        }
        if (step === 2) {
          return {
            content: [
              {
                type: "tool-call",
                toolCallId: "call_2",
                toolName: "compile_pdf",
                input: JSON.stringify({ promptSummary: "Draft v1" }),
              },
            ],
            finishReason: { unified: "tool-calls", raw: "tool_calls" },
            usage: EMPTY_USAGE,
            warnings: [],
          };
        }
        if (step === 3) {
          return {
            content: [
              {
                type: "tool-call",
                toolCallId: "call_3",
                toolName: "patch_tex",
                input: JSON.stringify({
                  find: "\\badmacro",
                  replace: "Compiled cleanly.",
                }),
              },
            ],
            finishReason: { unified: "tool-calls", raw: "tool_calls" },
            usage: EMPTY_USAGE,
            warnings: [],
          };
        }
        if (step === 4) {
          return {
            content: [
              {
                type: "tool-call",
                toolCallId: "call_4",
                toolName: "compile_pdf",
                input: JSON.stringify({ promptSummary: "Fixed LaTeX v1" }),
              },
            ],
            finishReason: { unified: "tool-calls", raw: "tool_calls" },
            usage: EMPTY_USAGE,
            warnings: [],
          };
        }
        return {
          content: [{ type: "text", text: "Compiled v1 after fixing macro." }],
          finishReason: { unified: "stop", raw: "stop" },
          usage: EMPTY_USAGE,
          warnings: [],
        };
      },
    });

    const healingStatuses: DocumentAgentToolStatus[] = [];
    const agent = createPdfAgent({
      model: healingModel,
      services: { repository, storage, compiler: healingCompiler },
    });

    const healResult = await agent.generate(
      {
        conversationId: "conv_heal",
        userId: "user_alice",
        onStatus: (s) => healingStatuses.push(s),
      },
      { prompt: "Create an executive report" },
    );

    expect(compileCallCount).toBe(2);
    expect(healResult.compileAttempts).toBe(2);
    expect(healResult.revision?.version).toBe(1);
    expect(healResult.text).toBe("Compiled v1 after fixing macro.");
    expect(healingStatuses).toContain("editing_latex");
    expect(healingStatuses).toContain("compiling_pdf");
    expect(healingStatuses).toContain("fixing_latex");
    expect(healingStatuses[healingStatuses.length - 1]).toBe("ready");

    // 2. Hard cap at 3 compile retries even if model keeps trying
    let alwaysFailCompileCalls = 0;
    const failingCompiler: CompilerClient = {
      async compile(): Promise<PdfCompileResult> {
        alwaysFailCompileCalls += 1;
        return {
          ok: false,
          errors: [
            {
              line: 38,
              message: "Fatal syntax error",
              context: "> 38: \\broken",
            },
          ],
          rawLogTail: "! Fatal syntax error",
        };
      },
    };

    let failStep = 0;
    const stubbornModel = new MockLanguageModelV4({
      doGenerate: async () => {
        failStep += 1;
        if (failStep === 1) {
          return {
            content: [
              {
                type: "tool-call",
                toolCallId: "f_1",
                toolName: "create_from_template",
                input: JSON.stringify({
                  templateId: "invoice",
                  title: "Broken Invoice",
                  bodyTex: "\\broken",
                }),
              },
            ],
            finishReason: { unified: "tool-calls", raw: "tool_calls" },
            usage: EMPTY_USAGE,
            warnings: [],
          };
        }
        if (failStep <= 5) {
          return {
            content: [
              {
                type: "tool-call",
                toolCallId: `f_c_${failStep}`,
                toolName: "compile_pdf",
                input: JSON.stringify({}),
              },
            ],
            finishReason: { unified: "tool-calls", raw: "tool_calls" },
            usage: EMPTY_USAGE,
            warnings: [],
          };
        }
        return {
          content: [{ type: "text", text: "Compilation failed after 3 attempts." }],
          finishReason: { unified: "stop", raw: "stop" },
          usage: EMPTY_USAGE,
          warnings: [],
        };
      },
    });

    const cappedStatuses: DocumentAgentToolStatus[] = [];
    const cappedAgent = createPdfAgent({
      model: stubbornModel,
      services: { repository, storage, compiler: failingCompiler },
      maxCompileAttempts: 5, // must still hard-cap at 3!
    });

    const cappedResult = await cappedAgent.generate(
      {
        conversationId: "conv_cap",
        userId: "user_alice",
        onStatus: (s) => cappedStatuses.push(s),
      },
      { prompt: "Create invoice" },
    );

    expect(alwaysFailCompileCalls).toBe(3);
    expect(cappedResult.compileAttempts).toBe(3);
    expect(cappedResult.revision).toBeNull();
    expect(cappedStatuses).toContain("failed");

    await repository.close();
  });
});
