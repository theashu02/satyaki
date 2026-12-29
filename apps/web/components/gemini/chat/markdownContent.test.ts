import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MarkdownContent,
  splitStreamingMarkdownBlocks,
} from "./markdownContent";

describe("splitStreamingMarkdownBlocks", () => {
  test("does not split short messages", () => {
    const content = "First paragraph.\n\nSecond paragraph.";
    expect(splitStreamingMarkdownBlocks(content)).toEqual({
      stable: [],
      tail: content,
    });
  });

  test("splits completed paragraphs outside fences", () => {
    const p1 = "A".repeat(180) + "\n\n";
    const p2 = "B".repeat(180) + "\n\n";
    const p3 = "Streaming tail text";
    const result = splitStreamingMarkdownBlocks(p1 + p2 + p3);
    expect(result.stable).toEqual([p1, p2]);
    expect(result.tail).toBe(p3);
  });

  test("keeps open fenced code blocks unsplit across blank lines", () => {
    const header = "Intro paragraph " + "x".repeat(160) + "\n\n";
    const openFence = "```ts\nconst a = 1;\n\nconst b = 2;\n" + "c".repeat(120);
    const result = splitStreamingMarkdownBlocks(header + openFence);
    expect(result.stable).toEqual([header]);
    expect(result.tail).toBe(openFence);
  });

  test("splits after a closed fenced code block", () => {
    const code = "```ts\nconst a = 1;\n\nconst b = 2;\n```\n\n";
    const filler = "After code " + "z".repeat(260);
    const result = splitStreamingMarkdownBlocks(code + filler);
    expect(result.stable).toEqual([code]);
    expect(result.tail).toBe(filler);
  });

  test("keeps loose lists together until a heading starts", () => {
    const list =
      "- Item one " +
      "a".repeat(130) +
      "\n\n- Item two " +
      "b".repeat(130) +
      "\n\n";
    const heading = "## Next section\n\n";
    const body = "Body text";
    const result = splitStreamingMarkdownBlocks(list + heading + body);
    expect(result.stable).toEqual([list, heading]);
    expect(result.tail).toBe(body);
  });

  test("skips splitting when reference-style link definitions are present", () => {
    const content =
      "See [the docs][docs] for details.\n\n" +
      "More text " +
      "x".repeat(260) +
      "\n\n[docs]: https://example.com";
    expect(splitStreamingMarkdownBlocks(content)).toEqual({
      stable: [],
      tail: content,
    });
  });
});

describe("MarkdownContent table and HTML rendering (remark-gfm + rehype-raw + rehype-sanitize)", () => {
  test("renders <br>, <br/>, <br />, and <BR> inside GFM table cells as real line breaks", () => {
    const md = [
      "| Component | Responsibilities |",
      "| --- | --- |",
      "| Elysia (backend) | • Owns **Gmail integration**.<br>• Exposes **API**.<br/>• Handles **OAuth**.<br />• Tracking links.<BR>• Last line |",
      "| Next.js | • Renders `/mailer/...` pages.<br><br>• Calls Elysia API. |",
    ].join("\n");

    const html = renderToStaticMarkup(
      createElement(MarkdownContent, { content: md }),
    );

    expect(html).toContain("<table");
    expect(html).toContain("<br/>");
    expect(html).not.toContain("&lt;br&gt;");
    expect(html).not.toContain("&lt;br/&gt;");
    expect(html).not.toContain("&lt;br /&gt;");
    expect(html).toContain("<strong>Gmail integration</strong>");
    expect(html).toContain(">/mailer/...</code>");
  });

  test("keeps <br> literal inside inline code and fenced code blocks and sanitizes unsafe HTML", () => {
    const md = [
      "Use `<br>` in HTML or:",
      "",
      "```ts",
      'const html = "<div>line 1<br>line 2</div>";',
      "```",
      "",
      '<script>alert(1)</script><img src="x" onerror="alert(1)" />',
    ].join("\n");

    const html = renderToStaticMarkup(
      createElement(MarkdownContent, { content: md }),
    );

    expect(html).toContain(">&lt;br&gt;</code>");
    expect(html).toContain(">ts</span>");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("onerror");
  });

  test("renders knowledge-base document page images inline with clickable links", () => {
    const imageUrl =
      "http://localhost:4000/api/knowledge-base/documents/pi-doc123/pages/3/image?userId=user_default";
    const md = `![Figure 1: PIER-QA System Design](${imageUrl})`;

    const html = renderToStaticMarkup(
      createElement(MarkdownContent, { content: md }),
    );

    expect(html).toContain("<img");
    expect(html).toContain(`src="${imageUrl}"`);
    expect(html).toContain('alt="Figure 1: PIER-QA System Design"');
    expect(html).toContain(`href="${imageUrl}"`);
  });
});
