import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@liyanlabs/plugin-ui";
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

export function TurnItemView({ item, copy }: TurnItemViewProps) {
  if (item.type === "user_message") {
    return (
      <div className="codex-plugin-bubble" data-role="user">
        {item.text ?? ""}
      </div>
    );
  }

  if (item.type === "agent_message") {
    return (
      <div className="codex-plugin-bubble" data-role="assistant">
        {item.text ?? ""}
      </div>
    );
  }

  if (item.type === "reasoning") {
    return (
      <div className="codex-plugin-item-card">
        <Accordion type="single" collapsible>
          <AccordionItem value={item.id}>
            <AccordionTrigger>{copy.reasoningTitle}</AccordionTrigger>
            <AccordionContent>
              <p className="codex-plugin-muted">
                {item.summary ?? item.text ?? ""}
              </p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    );
  }

  if (item.type === "command") {
    const exitTone =
      item.exitCode === undefined
        ? "busy"
        : item.exitCode === 0
          ? "ok"
          : "error";
    return (
      <div className="codex-plugin-item-card">
        <div className="codex-plugin-item-head">
          <span>{copy.commandTitle}</span>
          <div className="codex-plugin-thread-meta">
            {item.status ? (
              <span className="codex-plugin-chip">{item.status}</span>
            ) : null}
            {item.exitCode !== undefined ? (
              <span
                className="codex-plugin-chip codex-plugin-mono"
                data-tone={exitTone}
              >
                {copy.exitCodeLabel} {item.exitCode}
              </span>
            ) : null}
          </div>
        </div>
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
      </div>
    );
  }

  if (item.type === "file_change") {
    return (
      <div className="codex-plugin-item-card">
        <div className="codex-plugin-item-head">
          <span>{copy.fileChangeTitle}</span>
          {item.path ? (
            <span className="codex-plugin-chip codex-plugin-mono">
              {item.path}
            </span>
          ) : null}
        </div>
        {item.diff ? (
          <pre className="codex-plugin-diff codex-plugin-mono">{item.diff}</pre>
        ) : item.text ? (
          <p className="codex-plugin-muted">{item.text}</p>
        ) : null}
      </div>
    );
  }

  if (item.type === "tool_call") {
    return (
      <div className="codex-plugin-item-card">
        <div className="codex-plugin-item-head">
          <span>
            {copy.toolCallTitle}
            {item.toolName ? ` · ${item.toolName}` : ""}
          </span>
          {item.status ? (
            <span className="codex-plugin-chip">{item.status}</span>
          ) : null}
        </div>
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
      </div>
    );
  }

  if (item.type === "plan") {
    return (
      <div className="codex-plugin-item-card">
        <div className="codex-plugin-item-head">
          <span>{copy.planTitle}</span>
        </div>
        <p>{item.text ?? item.summary ?? ""}</p>
      </div>
    );
  }

  return (
    <div className="codex-plugin-item-card">
      <div className="codex-plugin-item-head">
        <span className="codex-plugin-chip" data-tone="error">
          {copy.errorTitle}
        </span>
      </div>
      <p>{item.text ?? ""}</p>
    </div>
  );
}
