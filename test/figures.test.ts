import assert from "node:assert/strict";
import test from "node:test";
import { markdownToHtml } from "satteri";
import { markdownFigures } from "../src/markdown/figures.ts";

async function render(markdown: string) {
  const { html } = await markdownToHtml(markdown, {
    mdastPlugins: [markdownFigures],
    fileURL: new URL("file:///example.md"),
  });
  return html;
}

test("renders repeated Mermaid diagrams with distinct IDs and keeps their source", async () => {
  const block = "```mermaid\nflowchart LR\n  accTitle: 迁移\n  A(读取) --> B(校验)\n```";
  const html = await render([block, block, "```mermaid\nsequenceDiagram\n  A->>B: 请求\n```"].join("\n\n"));
  assert.equal(html.match(/class="mermaid mermaid-flowchart"/g)?.length, 2);
  assert.match(html, /mermaid-sequence/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(html, /<title[^>]*>迁移<\/title>/);
  assert.match(html, /A\(读取\) --&gt; B\(校验\)/);
});

test("keeps malformed diagrams as escaped text and continues rendering", async (t) => {
  const warning = t.mock.method(console, "warn", () => {});
  const html = await render("```mermaid\nbad <script>diagram</script>\n```\n\n```text\nunchanged\n```");
  assert.match(warning.mock.calls[0].arguments[0], /example\.md:1/);
  assert.match(html, /bad &lt;script&gt;diagram&lt;\/script&gt;/);
  assert.match(html, /class="language-text">unchanged/);
});

test("preserves nested files, sibling roots, comments and literal names", async () => {
  for (const tree of [
    "app/\n├── src/\n│   └── a b.ts\n└── index.ts",
    "app/\n  src/\n    a b.ts\n  index.ts",
  ]) {
    const html = await render("```tree\n" + tree + "  # A & B\n\n<plugin>/\n  empty/\n```");
    assert.equal(html.match(/<details open>/g)?.length, 3);
    assert.match(html, /a b\.ts.*?<\/details><\/li><li>.*?index\.ts/);
    assert.match(html, /class="tree-note">A &amp; B/);
    assert.match(html, /&lt;plugin&gt;\//);
    assert.doesNotMatch(html, /<plugin>/);
  }
});
