import React, { useMemo, useState, type ReactNode } from "react";
import type { CodexThreadItem } from "../shared/contract";
import {
  extractToolArgumentPreview,
  formatStructuredDetail,
  singleLinePreview,
  formatTraceGroupSummary,
} from "../shared/traceGroup";
import type { CodexLabels } from "../shared/translations";
import { MarkdownText } from "./MarkdownText";

interface TurnItemViewProps {
  item: CodexThreadItem;
  copy: CodexLabels;
}

function renderDiffLines(diff: string): ReactNode {
  const lines = diff.split("\n");
  return (
    <pre className="codex-plugin-diff codex-plugin-mono">
      {lines.map((line, index) => {
        let tone: string | undefined;
        if (line.startsWith("+") && !line.startsWith("+++")) {
          tone = "add";
        } else if (line.startsWith("-") && !line.startsWith("---")) {
          tone = "del";
        } else if (line.startsWith("@@") || line.startsWith("*** ")) {
          tone = "hunk";
        }
        return (
          <span
            key={index}
            className="codex-plugin-diff-line"
            data-diff={tone}
          >
            {line}
            {index < lines.length - 1 ? "\n" : ""}
          </span>
        );
      })}
    </pre>
  );
}

function TraceDisclosure({
  kind,
  summary,
  monoSummary,
  badge,
  badgeTone,
  monoBadge,
  children,
}: {
  kind: string;
  summary?: string;
  monoSummary?: boolean;
  badge?: string;
  badgeTone?: "ok" | "error" | "busy";
  monoBadge?: boolean;
  children?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const expandable = Boolean(children);

  if (!expandable) {
    return (
      <div className="codex-plugin-trace">
        <div className="codex-plugin-trace-static">
          <span className="codex-plugin-trace-kind">{kind}</span>
          {summary ? (
            <span
              className={
                monoSummary
                  ? "codex-plugin-trace-summary codex-plugin-mono"
                  : "codex-plugin-trace-summary"
              }
            >
              {summary}
            </span>
          ) : null}
          {badge ? (
            <span
              className={
                monoBadge
                  ? "codex-plugin-trace-exit codex-plugin-mono"
                  : "codex-plugin-trace-exit"
              }
              data-tone={badgeTone}
            >
              {badge}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="codex-plugin-trace">
      <button
        type="button"
        className="codex-plugin-trace-trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
      >
        <span className="codex-plugin-trace-chev" aria-hidden>
          ▸
        </span>
        <span className="codex-plugin-trace-kind">{kind}</span>
        {summary ? (
          <span
            className={
              monoSummary
                ? "codex-plugin-trace-summary codex-plugin-mono"
                : "codex-plugin-trace-summary"
            }
          >
            {summary}
          </span>
        ) : null}
        {badge ? (
          <span
            className={
              monoBadge
                ? "codex-plugin-trace-exit codex-plugin-mono"
                : "codex-plugin-trace-exit"
            }
            data-tone={badgeTone}
          >
            {badge}
          </span>
        ) : null}
      </button>
      {expanded ? (
        <div className="codex-plugin-trace-body">{children}</div>
      ) : null}
    </div>
  );
}

export const TurnItemView = React.memo(function TurnItemView({
  item,
  copy,
}: TurnItemViewProps) {
  if (item.type === "user_message") {
    return (
      <div className="codex-plugin-bubble-user" data-role="user">
        <MarkdownText text={item.text ?? ""} />
      </div>
    );
  }

  if (item.type === "agent_message") {
    return (
      <div className="codex-plugin-prose" data-role="assistant">
        <MarkdownText text={item.text ?? ""} />
      </div>
    );
  }

  if (item.type === "reasoning") {
    const body = (item.summary ?? item.text ?? "").trim();
    return (
      <TraceDisclosure
        kind={copy.reasoningTitle}
        summary={singleLinePreview(body, 110)}
      >
        {body ? (
          <div className="codex-plugin-trace-prose">
            <MarkdownText text={body} />
          </div>
        ) : undefined}
      </TraceDisclosure>
    );
  }

  if (item.type === "command") {
    const exitTone =
      item.exitCode === undefined
        ? "busy"
        : item.exitCode === 0
          ? "ok"
          : "error";
    const exitBadge =
      item.exitCode !== undefined
        ? item.exitCode === 0
          ? "✓ 0"
          : `✕ ${item.exitCode}`
        : item.status || "…";
    const hasDetails = Boolean(item.command || item.output);
    return (
      <TraceDisclosure
        kind={copy.commandTitle}
        summary={singleLinePreview(item.command, 110)}
        monoSummary
        badge={exitBadge}
        badgeTone={exitTone}
        monoBadge
      >
        {hasDetails ? (
          <>
            {item.command ? (
              <pre className="codex-plugin-codeblock codex-plugin-mono">
                $ {item.command}
              </pre>
            ) : null}
            {item.output ? (
              <pre className="codex-plugin-codeblock codex-plugin-mono">
                {item.output}
              </pre>
            ) : null}
          </>
        ) : undefined}
      </TraceDisclosure>
    );
  }

  if (item.type === "file_change") {
    const hasDetails = Boolean(item.diff || item.text || item.result);
    return (
      <TraceDisclosure
        kind={copy.fileChangeTitle}
        summary={item.path}
        monoSummary
      >
        {hasDetails ? (
          <>
            {item.diff ? (
              renderDiffLines(item.diff)
            ) : item.text ? (
              <pre className="codex-plugin-codeblock">{item.text}</pre>
            ) : null}
            {item.result !== undefined && item.result !== null ? (
              <pre className="codex-plugin-codeblock codex-plugin-mono">
                {formatStructuredDetail(item.result)}
              </pre>
            ) : null}
          </>
        ) : undefined}
      </TraceDisclosure>
    );
  }

  if (item.type === "tool_call") {
    const argPreview = extractToolArgumentPreview(item.arguments);
    const summaryText = argPreview
      ? `${item.toolName ?? ""} · ${argPreview}`.replace(/^ · /, "")
      : item.toolName;
    const hasDetails =
      item.arguments !== undefined ||
      item.result !== undefined ||
      Boolean(item.text || item.summary);
    return (
      <TraceDisclosure
        kind={copy.toolCallTitle}
        summary={summaryText}
        monoSummary={!argPreview}
        badge={item.status}
      >
        {hasDetails ? (
          <>
            {item.arguments !== undefined ? (
              <pre className="codex-plugin-codeblock codex-plugin-mono">
                {formatStructuredDetail(item.arguments)}
              </pre>
            ) : null}
            {item.result !== undefined ? (
              <pre className="codex-plugin-codeblock codex-plugin-mono">
                {formatStructuredDetail(item.result)}
              </pre>
            ) : null}
            {item.arguments === undefined &&
            item.result === undefined &&
            (item.text || item.summary) ? (
              <pre className="codex-plugin-codeblock">
                {item.text ?? item.summary}
              </pre>
            ) : null}
          </>
        ) : undefined}
      </TraceDisclosure>
    );
  }

  if (item.type === "plan") {
    const body = (item.text ?? item.summary ?? "").trim();
    return (
      <TraceDisclosure
        kind={copy.planTitle}
        summary={singleLinePreview(body, 110)}
      >
        {body ? (
          <div className="codex-plugin-trace-prose">
            <MarkdownText text={body} />
          </div>
        ) : undefined}
      </TraceDisclosure>
    );
  }

  return (
    <div className="codex-plugin-error-card" role="alert">
      <strong>{copy.errorTitle}: </strong>
      <MarkdownText text={item.text ?? ""} />
    </div>
  );
});

export const TraceGroupView = React.memo(function TraceGroupView({
  items,
  copy,
}: {
  items: readonly CodexThreadItem[];
  copy: CodexLabels;
}) {
  const [expanded, setExpanded] = useState(false);
  const summary = useMemo(
    () => formatTraceGroupSummary(items, copy),
    [items, copy],
  );
  return (
    <div className="codex-plugin-trace-group">
      <button
        type="button"
        className="codex-plugin-trace-trigger codex-plugin-trace-group-trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
      >
        <span className="codex-plugin-trace-chev" aria-hidden>
          ▸
        </span>
        <span className="codex-plugin-trace-kind">
          {items.length} {copy.stepsGroupLabel}
        </span>
        {summary ? (
          <span className="codex-plugin-trace-summary">{summary}</span>
        ) : null}
      </button>
      {expanded ? (
        <div className="codex-plugin-trace-group-body">
          {items.map((item) => (
            <TurnItemView key={item.id} item={item} copy={copy} />
          ))}
        </div>
      ) : null}
    </div>
  );
});
