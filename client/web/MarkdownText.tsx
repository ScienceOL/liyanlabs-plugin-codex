import React, { useMemo } from "react";
import {
  parseMarkdown,
  type MarkdownBlockNode,
  type MarkdownInlineNode,
} from "../shared/markdown";

function renderInlines(
  nodes: readonly MarkdownInlineNode[],
  keyPrefix: string,
): React.ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case "text":
        return <React.Fragment key={key}>{node.text}</React.Fragment>;
      case "code":
        return (
          <code key={key} className="codex-plugin-md-code-inline">
            {node.text}
          </code>
        );
      case "strong":
        return (
          <strong key={key} className="codex-plugin-md-strong">
            {renderInlines(node.children, key)}
          </strong>
        );
      case "em":
        return (
          <em key={key} className="codex-plugin-md-em">
            {renderInlines(node.children, key)}
          </em>
        );
      case "strike":
        return (
          <del key={key} className="codex-plugin-md-strike">
            {renderInlines(node.children, key)}
          </del>
        );
      case "link":
        return (
          <a
            key={key}
            className="codex-plugin-md-link"
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {renderInlines(node.children, key)}
          </a>
        );
    }
  });
}

function renderLines(lines: readonly MarkdownInlineNode[][], keyPrefix: string) {
  return lines.map((line, idx) => (
    <React.Fragment key={`${keyPrefix}-l-${idx}`}>
      {idx > 0 ? <br /> : null}
      {renderInlines(line, `${keyPrefix}-l-${idx}`)}
    </React.Fragment>
  ));
}

function renderBlock(block: MarkdownBlockNode, idx: number): React.ReactNode {
  const key = `b-${idx}`;
  switch (block.type) {
    case "heading": {
      const levelClass = `codex-plugin-md-h codex-plugin-md-h${Math.min(block.level, 4)}`;
      return (
        <div key={key} className={levelClass} role="heading" aria-level={block.level}>
          {renderInlines(block.inlines, key)}
        </div>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="codex-plugin-md-p">
          {renderLines(block.lines, key)}
        </p>
      );
    case "code":
      return (
        <div key={key} className="codex-plugin-md-code-block">
          {block.language ? (
            <div className="codex-plugin-md-code-lang">{block.language}</div>
          ) : null}
          <pre className="codex-plugin-md-pre">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case "blockquote":
      return (
        <blockquote key={key} className="codex-plugin-md-quote">
          {renderLines(block.lines, key)}
        </blockquote>
      );
    case "list":
      return block.ordered ? (
        <ol key={key} className="codex-plugin-md-list codex-plugin-md-list-ol">
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-i-${itemIdx}`} className="codex-plugin-md-li">
              {renderInlines(item.inlines, `${key}-i-${itemIdx}`)}
            </li>
          ))}
        </ol>
      ) : (
        <ul key={key} className="codex-plugin-md-list codex-plugin-md-list-ul">
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-i-${itemIdx}`} className="codex-plugin-md-li">
              {renderInlines(item.inlines, `${key}-i-${itemIdx}`)}
            </li>
          ))}
        </ul>
      );
    case "table":
      return (
        <div key={key} className="codex-plugin-md-table-wrap">
          <table className="codex-plugin-md-table">
            <thead>
              <tr>
                {block.headers.map((header, colIdx) => (
                  <th key={`${key}-h-${colIdx}`}>
                    {renderInlines(header, `${key}-h-${colIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIdx) => (
                <tr key={`${key}-r-${rowIdx}`}>
                  {row.map((cell, colIdx) => (
                    <td key={`${key}-r-${rowIdx}-c-${colIdx}`}>
                      {renderInlines(cell, `${key}-r-${rowIdx}-c-${colIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "hr":
      return <hr key={key} className="codex-plugin-md-hr" />;
  }
}

export interface MarkdownTextProps {
  text: string;
  className?: string;
}

export const MarkdownText: React.FC<MarkdownTextProps> = React.memo(
  ({ text, className }) => {
    const blocks = useMemo(() => parseMarkdown(text), [text]);
    if (blocks.length === 0) return null;
    return (
      <div
        className={
          className ? `codex-plugin-md ${className}` : "codex-plugin-md"
        }
      >
        {blocks.map((block, idx) => renderBlock(block, idx))}
      </div>
    );
  },
);
