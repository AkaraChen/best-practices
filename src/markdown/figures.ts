import { icons } from "@iconify-json/ph";
import { defineMdastPlugin, hastToHtml } from "satteri";

function text(value: string) {
  return hastToHtml({ type: "text", value });
}

function icon(name: string) {
  return `<svg aria-hidden="true" viewBox="0 0 256 256">${icons.icons[name].body}</svg>`;
}

interface Entry {
  name: string;
  note: string;
  children: Entry[];
}

// Both "tree" connectors and plain indentation give each node a column.
// A node belongs to the nearest preceding entry in a smaller column.
function parseTree(source: string) {
  const roots: Entry[] = [];
  const stack = [{ column: -1, children: roots }];
  for (const line of source.split("\n")) {
    const prefix = line.match(/^(?:[\s│]|\|(?!-))*(?:[├└+|`\\](?:─+|-+)\s*)?/u)![0];
    const label = line.slice(prefix.length).trimEnd();
    if (!label) continue;
    const column = prefix.replaceAll("\t", "    ").length;
    const [name, note = ""] = label.split(/\s+#\s+(.*)/u);
    const entry: Entry = { name, note, children: [] };
    while (stack.at(-1)!.column >= column) stack.pop();
    stack.at(-1)!.children.push(entry);
    stack.push({ column, children: entry.children });
  }
  return roots;
}

function treeList(entries: Entry[]): string {
  const rows = entries.map(({ name, note, children }) => {
    const folder = children.length > 0 || name.endsWith("/");
    const glyph = folder ? "folder-simple-fill" : name.endsWith(".json") ? "brackets-curly" : "file-code";
    const label = `<span class="tree-label">${icon(glyph)}<span>${text(name)}</span></span>`;
    const row = label + (note ? `<span class="tree-note">${text(note)}</span>` : "");
    return children.length
      ? `<li><details open><summary>${row}</summary>${treeList(children)}</details></li>`
      : `<li><div class="tree-leaf">${row}</div></li>`;
  });
  return `<ul role="list">${rows.join("")}</ul>`;
}

function figure(title: string, source: string, body: string, kind: "mermaid" | "tree") {
  const diagram = kind === "mermaid";
  const control = diagram
    ? `<button type="button" data-zoom aria-haspopup="dialog">${icon("arrows-out")}放大</button>`
    : `<button type="button" data-fold>全部折叠</button>`;
  return `<figure class="doc-figure">
    <figcaption>
      <span>${icon(diagram ? "flow-arrow" : "tree-structure")}${text(title)}</span>
      <div hidden>${control}
        <button type="button" data-source aria-pressed="false">${icon("code")}源码</button>
        <button type="button" data-copy-source>${icon("copy")}<span>复制</span></button>
      </div>
    </figcaption>
    ${body}
    <pre class="figure-source" hidden><code>${text(source)}</code></pre>
  </figure>`;
}

// This factory runs once per document. Repeated diagrams need distinct SVG IDs.
export function markdownFigures() {
  let index = 0;
  return defineMdastPlugin({
    name: "markdown-figures",
    options: { position: true },
    async code(node, ctx) {
      const { value, meta, lang } = node;
      if (lang === "tree" || lang === "filetree") {
        const body = `<div class="file-tree">${treeList(parseTree(value))}</div>`;
        return { type: "html", value: figure(meta || "目录结构", value, body, "tree") };
      }
      if (lang !== "mermaid") return;

      const id = `diagram-${++index}`;
      const { render } = await import("mermaid");
      try {
        const { svg } = await render(id, value, {
          config: {
            securityLevel: "strict",
            theme: "auto",
            fontFamily: "Arial, sans-serif",
            themeVariables: { fontSize: "16px" },
            flowchart: { nodeSpacing: 40, rankSpacing: 36, padding: 12, wrappingWidth: 280 },
          },
        });
        const title = meta || value.match(/^\s*accTitle:\s*(.+)$/m)?.[1] || "Mermaid 图表";
        const body = `<div class="diagram-canvas">${svg}</div>`;
        return { type: "html", value: figure(title, value, body, "mermaid") };
      } catch (error) {
        console.warn(`[mermaid] ${ctx.fileURL?.pathname}:${node.position?.start.line} ${error}`);
        return { type: "html", value: `<pre data-language="mermaid"><code>${text(value)}</code></pre>` };
      }
    },
  });
}
