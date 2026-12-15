import { describe, expect, it } from "bun:test";
import {
  createLatexCompilerFetchHandler,
  decodeAssetBase64,
  parseLatexLog,
  sanitizeAssetFilename,
  validateTexSource,
} from "./server.js";

describe("latex-compiler server helpers", () => {
  it("parses up to 5 errors with +/- 3 lines of context, Overfull \\hbox warnings, and pageCount", () => {
    const texSource = [
      "\\documentclass{article}",
      "\\begin{document}",
      "Line 3 normal",
      "Line 4 normal",
      "Line 5 \\badcommand{oops}",
      "Line 6 normal",
      "Line 7 normal",
      "Line 8 normal",
      "Line 9 \\begin{unknownenv}",
      "Line 10 \\end{document}",
    ].join("\n");

    const sampleLog = [
      "This is LuaHBTeX, Version 1.18.0",
      "Overfull \\hbox (14.23pt too wide) in paragraph at lines 4--5",
      "! Undefined control sequence.",
      "l.5 Line 5 \\badcommand",
      "                      {oops}",
      "! LaTeX Error: Environment unknownenv undefined.",
      "",
      "See the LaTeX manual or LaTeX Companion for explanation.",
      "Type  H <return>  for immediate help.",
      " ...                                              ",
      "l.9 Line 9 \\begin{unknownenv}",
      "                              ",
      "! Error three.",
      "l.2 \\begin{document}",
      "! Error four.",
      "l.3 Line 3 normal",
      "! Error five.",
      "l.4 Line 4 normal",
      "! Error six should be capped.",
      "l.6 Line 6 normal",
      "!  ==> Fatal error occurred, no output PDF file produced!",
      "Output written on /tmp/jobs/550e8400-e29b-41d4-a716-446655440000/main.pdf (2 pa",
      "ges, 18432 bytes).",
    ].join("\n");

    const parsed = parseLatexLog(sampleLog, texSource);
    expect(parsed.errors).toHaveLength(5);
    expect(parsed.errors[0]?.line).toBe(5);
    expect(parsed.errors[0]?.message).toBe("Undefined control sequence.");
    expect(parsed.errors[0]?.context).toContain("  2: \\begin{document}");
    expect(parsed.errors[0]?.context).toContain("> 5: Line 5 \\badcommand{oops}");
    expect(parsed.errors[0]?.context).toContain("  8: Line 8 normal");
    expect(parsed.errors[1]?.line).toBe(9);
    expect(parsed.errors[1]?.message).toBe(
      "LaTeX Error: Environment unknownenv undefined.",
    );
    expect(parsed.warnings).toEqual([
      "Overfull \\hbox (14.23pt too wide) in paragraph at lines 4--5",
    ]);
    expect(parsed.pageCount).toBe(2);
  });

  it("rejects dangerous TeX primitives and path traversal while allowing normal LaTeX", () => {
    expect(
      validateTexSource(
        "\\documentclass{article}\n\\begin{document}\nHello\\end{document}",
      ),
    ).toBeNull();
    expect(
      validateTexSource("\\includegraphics[width=0.5\\linewidth]{chart.png}"),
    ).toBeNull();

    for (const dangerous of [
      "\\immediate\\write18{id}",
      "\\write 18{ls}",
      "\\openin1=/etc/passwd",
      "\\openout1=/tmp/pwn",
      "\\input{/etc/passwd}",
      "\\include{ /etc/shadow }",
      "\\input{../../secret}",
      "\\directlua{os.execute('id')}",
      "\\includegraphics{../escape.png}",
    ]) {
      const err = validateTexSource(
        `\\documentclass{article}\n${dangerous}\n\\end{document}`,
      );
      expect(err).not.toBeNull();
      expect(err?.line).toBe(2);
    }
  });

  it("sanitizes asset filenames and decodes base64 payloads", () => {
    expect(sanitizeAssetFilename("diagram_1.png")).toBe("diagram_1.png");
    expect(() => sanitizeAssetFilename("../evil.png")).toThrow();
    expect(() => sanitizeAssetFilename("sub/dir.png")).toThrow();
    expect(() => sanitizeAssetFilename(".latexmkrc")).toThrow();
    expect(() => sanitizeAssetFilename("main.tex")).toThrow();
    expect(() => sanitizeAssetFilename("script.sh")).toThrow();

    const bytes = decodeAssetBase64(
      "test.png",
      "data:image/png;base64,SGVsbG8=",
    );
    expect(new TextDecoder().decode(bytes)).toBe("Hello");
  });

  it("serves /health and validates /compile requests", async () => {
    const handler = createLatexCompilerFetchHandler({
      compileFn: async ({ tex, assets }) => {
        expect(tex).toContain("Hello");
        expect(assets.has("logo.png")).toBe(true);
        return {
          ok: true,
          pdfBase64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
          warnings: [],
          pageCount: 1,
        };
      },
    });

    const healthRes = await handler(new Request("http://localhost/health"));
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true, engine: "lualatex" });

    const rejectedRes = await handler(
      new Request("http://localhost/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tex: "\\documentclass{article}\\directlua{os.exit()}",
        }),
      }),
    );
    expect(rejectedRes.status).toBe(400);
    const rejectedJson = (await rejectedRes.json()) as {
      ok: boolean;
      errors: Array<{ message: string }>;
    };
    expect(rejectedJson.ok).toBe(false);
    expect(rejectedJson.errors[0]?.message).toContain("\\directlua");

    const okRes = await handler(
      new Request("http://localhost/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tex: "\\documentclass{article}\\begin{document}Hello\\end{document}",
          assets: {
            "logo.png": Buffer.from("PNGDATA").toString("base64"),
          },
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { ok: boolean; pageCount: number };
    expect(okJson.ok).toBe(true);
    expect(okJson.pageCount).toBe(1);
  });
});
