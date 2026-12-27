import { useState, type ReactNode } from "react";
import type { CodexThreadItem } from "../shared/contract";
import type { CodexLabels } from "../shared/translations";

interface TurnItemViewProps {
  item: CodexThreadItem;
  copy: CodexLabels;
}

function formatStructured(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function singleLinePreview(text: string | undefined): string {
  if (!text) return "";
  return text.replace(/\s+/g, " ").trim();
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
  return (
    <div className="codex-plugin-trace">
      <button
        type="button"
        className="codex-plugin-trace-trigger"
        aria-expanded={expanded}
        onClick={() => expandable && setExpanded((current) => !current)}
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
      {expanded && expandable ? (
        <div className="codex-plugin-trace-body">{children}</div>
      ) : null}
    </div>
  );
}

export function TurnItemView({ item, copy }: TurnItemViewProps) {
  if (item.type === "user_message") {
    return (
      <div className="codex-plugin-bubble-user" data-role="user">
        {item.text ?? ""}
      </div>
    );
  }

  if (item.type === "agent_message") {
    return (
      <div className="codex-plugin-prose" data-role="assistant">
        {item.text ?? ""}
      </div>
    );
  }

  if (item.type === "reasoning") {
    const body = item.summary ?? item.text ?? "";
    return (
      <TraceDisclosure
        kind={copy.reasoningTitle}
        summary={singleLinePreview(body)}
      >
        {body ? <pre className="codex-plugin-codeblock">{body}</pre> : undefined}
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
        summary={singleLinePreview(item.command)}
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
    const hasDetails = Boolean(item.diff || item.text);
    return (
      <TraceDisclosure
        kind={copy.fileChangeTitle}
        summary={item.path}
        monoSummary
      >
        {hasDetails ? (
          item.diff ? (
            <pre className="codex-plugin-diff codex-plugin-mono">
              {item.diff}
            </pre>
          ) : (
            <pre className="codex-plugin-codeblock">{item.text}</pre>
          )
        ) : undefined}
      </TraceDisclosure>
    );
  }

  if (item.type === "tool_call") {
    const hasDetails =
      item.arguments !== undefined || item.result !== undefined;
    return (
      <TraceDisclosure
        kind={copy.toolCallTitle}
        summary={item.toolName}
        monoSummary
        badge={item.status}
      >
        {hasDetails ? (
          <>
            {item.arguments !== undefined ? (
              <pre className="codex-plugin-codeblock codex-plugin-mono">
                {formatStructured(item.arguments)}
              </pre>
            ) : null}
            {item.result !== undefined ? (
              <pre className="codex-plugin-codeblock codex-plugin-mono">
                {formatStructured(item.result)}
              </pre>
            ) : null}
          </>
        ) : undefined}
      </TraceDisclosure>
    );
  }

  if (item.type === "plan") {
    const body = item.text ?? item.summary ?? "";
    return (
      <TraceDisclosure kind={copy.planTitle} summary={singleLinePreview(body)}>
        {body ? <pre className="codex-plugin-codeblock">{body}</pre> : undefined}
      </TraceDisclosure>
    );
  }

  return (
    <div className="codex-plugin-error-card" role="alert">
      <strong>{copy.errorTitle}: </strong>
      {item.text ?? ""}
    </div>
  );
}
