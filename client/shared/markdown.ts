export type MarkdownInlineNode =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "strong"; children: MarkdownInlineNode[] }
  | { type: "em"; children: MarkdownInlineNode[] }
  | { type: "strike"; children: MarkdownInlineNode[] }
  | { type: "link"; href: string; children: MarkdownInlineNode[] };

export type MarkdownBlockNode =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; inlines: MarkdownInlineNode[] }
  | { type: "paragraph"; lines: MarkdownInlineNode[][] }
  | { type: "code"; language: string; code: string }
  | { type: "blockquote"; lines: MarkdownInlineNode[][] }
  | { type: "list"; ordered: boolean; items: Array<{ marker: string; inlines: MarkdownInlineNode[] }> }
  | { type: "table"; headers: MarkdownInlineNode[][]; rows: MarkdownInlineNode[][][] }
  | { type: "hr" };

const MAX_INLINE_DEPTH = 3;

export function sanitizeMarkdownUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    lower.startsWith("mailto:")
  ) {
    return trimmed;
  }
  return null;
}

function isHorizontalRule(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 3) return false;
  const ch = trimmed[0];
  if (ch !== "-" && ch !== "*" && ch !== "_") return false;
  let count = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const c = trimmed[i];
    if (c === ch) {
      count++;
    } else if (c !== " " && c !== "\t") {
      return false;
    }
  }
  return count >= 3;
}

function parseFenceOpen(line: string): { marker: "`" | "~"; count: number; language: string } | null {
  const trimmed = line.trimStart();
  const ch = trimmed[0];
  if (ch !== "`" && ch !== "~") return null;
  let count = 0;
  while (count < trimmed.length && trimmed[count] === ch) {
    count++;
  }
  if (count < 3) return null;
  const rest = trimmed.slice(count).trim();
  if (ch === "`" && rest.indexOf("`") !== -1) return null;
  const spaceIdx = rest.search(/\s/);
  const language = spaceIdx === -1 ? rest : rest.slice(0, spaceIdx);
  return { marker: ch, count, language };
}

function isFenceClose(line: string, marker: "`" | "~", minCount: number): boolean {
  const trimmed = line.trim();
  if (trimmed.length < minCount) return false;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] !== marker) return false;
  }
  return true;
}

function parseHeading(line: string): { level: 1 | 2 | 3 | 4 | 5 | 6; text: string } | null {
  const trimmed = line.trimStart();
  let hashes = 0;
  while (hashes < trimmed.length && hashes < 6 && trimmed[hashes] === "#") {
    hashes++;
  }
  if (hashes === 0 || hashes >= trimmed.length) return null;
  if (trimmed[hashes] !== " " && trimmed[hashes] !== "\t") return null;
  const text = trimmed.slice(hashes + 1).replace(/\s+#+\s*$/, "").trim();
  if (!text) return null;
  return { level: hashes as 1 | 2 | 3 | 4 | 5 | 6, text };
}

function parseListItem(line: string): { ordered: boolean; marker: string; text: string } | null {
  const match = line.match(/^\s{0,4}(?:([-*+])|(\d{1,3})[.)])\s+(.*)$/);
  if (!match) return null;
  if (match[1]) {
    return { ordered: false, marker: "•", text: match[3] ?? "" };
  }
  return { ordered: true, marker: `${match[2]}.`, text: match[3] ?? "" };
}

function splitTableRow(line: string): string[] | null {
  if (line.indexOf("|") === -1) return null;
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) {
    trimmed = trimmed.slice(0, -1);
  }
  const cells: string[] = [];
  let current = "";
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const c = trimmed[i]!;
    if (c === "\\" && i + 1 < trimmed.length && trimmed[i + 1] === "|") {
      current += "|";
      i++;
      continue;
    }
    if (c === "`") {
      inCode = !inCode;
      current += c;
      continue;
    }
    if (c === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += c;
  }
  cells.push(current.trim());
  return cells.length >= 2 ? cells : null;
}

function isTableDelimiterRow(line: string, expectedCols: number): boolean {
  const cells = splitTableRow(line);
  if (!cells || cells.length !== expectedCols) return false;
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/.test(cell)) return false;
  }
  return true;
}

function isBlockBoundary(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  if (!line.trim()) return true;
  if (parseFenceOpen(line)) return true;
  if (parseHeading(line)) return true;
  if (isHorizontalRule(line)) return true;
  if (/^\s*>\s?/.test(line)) return true;
  if (parseListItem(line)) return true;
  const tableHeader = splitTableRow(line);
  if (
    tableHeader &&
    index + 1 < lines.length &&
    isTableDelimiterRow(lines[index + 1]!, tableHeader.length)
  ) {
    return true;
  }
  return false;
}

export function parseMarkdown(source: string): MarkdownBlockNode[] {
  const normalized = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!normalized.trim()) return [];
  const lines = normalized.split("\n");
  const blocks: MarkdownBlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = parseFenceOpen(line);
    if (fence) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !isFenceClose(lines[i]!, fence.marker, fence.count)) {
        codeLines.push(lines[i]!);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({
        type: "code",
        language: fence.language,
        code: codeLines.join("\n"),
      });
      continue;
    }

    const heading = parseHeading(line);
    if (heading) {
      blocks.push({
        type: "heading",
        level: heading.level,
        inlines: parseInlineMarkdown(heading.text, 0),
      });
      i++;
      continue;
    }

    if (isHorizontalRule(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines: MarkdownInlineNode[][] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i]!)) {
        const stripped = lines[i]!.replace(/^\s*>\s?/, "");
        quoteLines.push(parseInlineMarkdown(stripped, 0));
        i++;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    const tableHeader = splitTableRow(line);
    if (
      tableHeader &&
      i + 1 < lines.length &&
      isTableDelimiterRow(lines[i + 1]!, tableHeader.length)
    ) {
      const headers = tableHeader.map((cell) => parseInlineMarkdown(cell, 0));
      const rows: MarkdownInlineNode[][][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.trim()) {
        const rowCells = splitTableRow(lines[i]!);
        if (!rowCells) break;
        const padded = headers.map((_, colIdx) =>
          parseInlineMarkdown(rowCells[colIdx] ?? "", 0),
        );
        rows.push(padded);
        i++;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    const firstItem = parseListItem(line);
    if (firstItem) {
      const ordered = firstItem.ordered;
      const items: Array<{ marker: string; inlines: MarkdownInlineNode[] }> = [];
      while (i < lines.length) {
        const parsed = parseListItem(lines[i]!);
        if (!parsed || parsed.ordered !== ordered) break;
        items.push({
          marker: parsed.marker,
          inlines: parseInlineMarkdown(parsed.text, 0),
        });
        i++;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const paragraphLines: MarkdownInlineNode[][] = [];
    while (i < lines.length && !isBlockBoundary(lines, i)) {
      paragraphLines.push(parseInlineMarkdown(lines[i]!, 0));
      i++;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paragraphLines });
    } else {
      i++;
    }
  }

  return blocks;
}

function pushText(nodes: MarkdownInlineNode[], value: string) {
  if (!value) return;
  const prev = nodes[nodes.length - 1];
  if (prev && prev.type === "text") {
    prev.text += value;
  } else {
    nodes.push({ type: "text", text: value });
  }
}

function findClosingDelimiter(text: string, start: number, delim: string): number {
  let idx = start;
  while (idx < text.length) {
    const found = text.indexOf(delim, idx);
    if (found === -1) return -1;
    if (found > 0 && text[found - 1] === "\\") {
      idx = found + delim.length;
      continue;
    }
    if (found > start) return found;
    idx = found + delim.length;
  }
  return -1;
}

function findLinkEnd(text: string, openBracket: number): { label: string; url: string; end: number } | null {
  let depth = 0;
  let closeBracket = -1;
  for (let i = openBracket; i < text.length; i++) {
    const c = text[i]!;
    if (c === "\\" && i + 1 < text.length) {
      i++;
      continue;
    }
    if (c === "[") depth++;
    else if (c === "]") {
      depth--;
      if (depth === 0) {
        closeBracket = i;
        break;
      }
    }
  }
  if (closeBracket === -1 || text[closeBracket + 1] !== "(") return null;
  let parenDepth = 0;
  let closeParen = -1;
  for (let i = closeBracket + 1; i < text.length; i++) {
    const c = text[i]!;
    if (c === "\\" && i + 1 < text.length) {
      i++;
      continue;
    }
    if (c === "(") parenDepth++;
    else if (c === ")") {
      parenDepth--;
      if (parenDepth === 0) {
        closeParen = i;
        break;
      }
    }
  }
  if (closeParen === -1) return null;
  return {
    label: text.slice(openBracket + 1, closeBracket),
    url: text.slice(closeBracket + 2, closeParen),
    end: closeParen + 1,
  };
}

export function parseInlineMarkdown(text: string, depth = 0): MarkdownInlineNode[] {
  if (!text) return [];
  if (depth >= MAX_INLINE_DEPTH) {
    return [{ type: "text", text }];
  }

  const nodes: MarkdownInlineNode[] = [];
  let i = 0;

  while (i < text.length) {
    const ch = text[i]!;

    // Inline code span
    if (ch === "`") {
      let tickCount = 1;
      while (i + tickCount < text.length && text[i + tickCount] === "`") {
        tickCount++;
      }
      const closer = "`".repeat(tickCount);
      const closeIdx = text.indexOf(closer, i + tickCount);
      if (closeIdx !== -1) {
        const inner = text.slice(i + tickCount, closeIdx);
        nodes.push({ type: "code", text: inner });
        i = closeIdx + tickCount;
        continue;
      }
      pushText(nodes, closer);
      i += tickCount;
      continue;
    }

    // Markdown link [label](url)
    if (ch === "[") {
      const link = findLinkEnd(text, i);
      if (link) {
        const safeUrl = sanitizeMarkdownUrl(link.url);
        const children = parseInlineMarkdown(link.label, depth + 1);
        if (safeUrl) {
          nodes.push({ type: "link", href: safeUrl, children });
        } else {
          for (const child of children) nodes.push(child);
        }
        i = link.end;
        continue;
      }
    }

    // Strong: **...**
    if (ch === "*" && text[i + 1] === "*") {
      const closeIdx = findClosingDelimiter(text, i + 2, "**");
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx);
        if (inner.trim()) {
          nodes.push({
            type: "strong",
            children: parseInlineMarkdown(inner, depth + 1),
          });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Strikethrough: ~~...~~
    if (ch === "~" && text[i + 1] === "~") {
      const closeIdx = findClosingDelimiter(text, i + 2, "~~");
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx);
        if (inner.trim()) {
          nodes.push({
            type: "strike",
            children: parseInlineMarkdown(inner, depth + 1),
          });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Emphasis: *...* (require non-whitespace adjacent to stars to avoid matching `a * b`)
    if (
      ch === "*" &&
      text[i + 1] !== "*" &&
      text[i + 1] !== undefined &&
      !/\s/.test(text[i + 1]!)
    ) {
      const closeIdx = findClosingDelimiter(text, i + 1, "*");
      if (closeIdx !== -1 && !/\s/.test(text[closeIdx - 1]!)) {
        const inner = text.slice(i + 1, closeIdx);
        if (inner) {
          nodes.push({
            type: "em",
            children: parseInlineMarkdown(inner, depth + 1),
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    pushText(nodes, ch);
    i++;
  }

  return nodes;
}
