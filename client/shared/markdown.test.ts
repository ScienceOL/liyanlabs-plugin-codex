import { describe, expect, it } from "vitest";
import { parseInlineMarkdown, parseMarkdown, sanitizeMarkdownUrl } from "./markdown";
import {
  extractToolArgumentPreview,
  groupTurnItems,
} from "./traceGroup";

describe("markdown parser", () => {
  it("parses headings, fenced code blocks, lists, quotes, tables, and CJK prose", () => {
    const src = [
      "## 修复总结",
      "",
      "已完成 **历史对话** 的 `tail-offset` 分页与 [链接](https://example.com/docs) 渲染。",
      "",
      "```ts",
      "const count = 42;",
      "```",
      "",
      "- 第一项 *斜体* 与 ~~删除线~~",
      "- 第二项",
      "",
      "> 引用说明",
      "",
      "| 项目 | 状态 |",
      "| --- | --- |",
      "| Codex | Done |",
      "",
      "---",
    ].join("\n");

    const blocks = parseMarkdown(src);
    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "paragraph",
      "code",
      "list",
      "blockquote",
      "table",
      "hr",
    ]);
    const code = blocks[2];
    expect(code?.type).toBe("code");
    if (code?.type === "code") {
      expect(code.language).toBe("ts");
      expect(code.code).toBe("const count = 42;");
    }
    const table = blocks[5];
    expect(table?.type).toBe("table");
    if (table?.type === "table") {
      expect(table.headers).toHaveLength(2);
      expect(table.rows).toHaveLength(1);
    }
  });

  it("rejects unsafe link schemes while preserving link label text", () => {
    expect(sanitizeMarkdownUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeMarkdownUrl("data:text/html,<script>")).toBeNull();
    expect(sanitizeMarkdownUrl("https://liyanlabs.com")).toBe(
      "https://liyanlabs.com",
    );

    const inlines = parseInlineMarkdown("[click](javascript:alert(1))");
    expect(inlines).toEqual([{ type: "text", text: "click" }]);
  });
});

describe("trace grouping and argument preview", () => {
  it("groups 4+ consecutive trace items between primary messages", () => {
    const items = [
      { id: "u1", type: "user_message" as const, text: "hi" },
      { id: "r1", type: "reasoning" as const, summary: "step 1" },
      { id: "c1", type: "command" as const, command: "ls" },
      { id: "c2", type: "command" as const, command: "pwd" },
      { id: "t1", type: "tool_call" as const, toolName: "read" },
      { id: "a1", type: "agent_message" as const, text: "done" },
    ];
    const segments = groupTurnItems(items);
    expect(segments).toHaveLength(3);
    expect(segments[0]?.kind).toBe("item");
    expect(segments[1]?.kind).toBe("trace_group");
    if (segments[1]?.kind === "trace_group") {
      expect(segments[1].items).toHaveLength(4);
    }
    expect(segments[2]?.kind).toBe("item");
  });

  it("extracts concise tool argument previews", () => {
    expect(
      extractToolArgumentPreview({ path: "src/app.tsx", other: 123 }),
    ).toBe("src/app.tsx");
    expect(
      extractToolArgumentPreview('{"query":"markdown renderer"}'),
    ).toBe("markdown renderer");
  });
});
