import { useState } from "react";
import { Button, Input, Loader } from "@liyanlabs/plugin-ui";
import type { CodexPendingApproval } from "../shared/contract";
import type { RespondApprovalInput } from "../shared/hooks";
import type { CodexLabels } from "../shared/translations";

interface ApprovalCardProps {
  approval: CodexPendingApproval;
  copy: CodexLabels;
  busy: boolean;
  onRespond: (input: RespondApprovalInput) => Promise<boolean>;
}

function approvalKindLabel(
  copy: CodexLabels,
  kind: CodexPendingApproval["kind"],
): string {
  switch (kind) {
    case "file_change":
      return copy.approvalFileChange;
    case "permissions":
      return copy.approvalPermissions;
    case "user_input":
      return copy.approvalUserInput;
    default:
      return copy.approvalCommand;
  }
}

export function ApprovalCard({
  approval,
  copy,
  busy,
  onRespond,
}: ApprovalCardProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const updateAnswer = (questionId: string, value: string) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  };

  const submitDecision = (decision: string) => {
    void onRespond({
      threadId: approval.threadId,
      approvalId: approval.approvalId,
      decision,
      answers: approval.kind === "user_input" ? answers : undefined,
    });
  };

  return (
    <section
      className="codex-plugin-approval"
      aria-label={copy.approvalRequired}
      data-testid={`approval-card-${approval.approvalId}`}
    >
      <div className="codex-plugin-approval-head">
        <span className="codex-plugin-approval-title">
          <span className="codex-plugin-dot" data-tone="warn" />
          <span>{approval.title || approvalKindLabel(copy, approval.kind)}</span>
        </span>
        <span className="codex-plugin-approval-tag">
          {copy.approvalRequired}
        </span>
      </div>
      {approval.summary ? (
        <p className="codex-plugin-muted" style={{ fontSize: 12.5 }}>
          {approval.summary}
        </p>
      ) : null}
      {approval.command ? (
        <pre className="codex-plugin-codeblock codex-plugin-mono">
          $ {approval.command}
        </pre>
      ) : null}
      {approval.cwd ? (
        <span
          className="codex-plugin-muted codex-plugin-mono"
          style={{ fontSize: 11.5 }}
        >
          {approval.cwd}
        </span>
      ) : null}
      {approval.paths && approval.paths.length > 0 ? (
        <div className="codex-plugin-thread-meta">
          {approval.paths.map((filePath) => (
            <span key={filePath} className="codex-plugin-chip codex-plugin-mono">
              {filePath}
            </span>
          ))}
        </div>
      ) : null}
      {approval.diff ? (
        <pre className="codex-plugin-diff codex-plugin-mono">
          {approval.diff}
        </pre>
      ) : null}
      {approval.kind === "user_input" &&
      approval.questions &&
      approval.questions.length > 0 ? (
        <div className="codex-plugin-turn">
          {approval.questions.map((question) => (
            <div key={question.id} className="codex-plugin-question">
              {question.header ? (
                <span className="codex-plugin-chip">{question.header}</span>
              ) : null}
              <span>{question.question}</span>
              {question.options && question.options.length > 0 ? (
                <div className="codex-plugin-option-row">
                  {question.options.map((option) => (
                    <Button
                      key={option.label}
                      type="button"
                      size="xs"
                      variant={
                        answers[question.id] === option.label
                          ? "default"
                          : "outline"
                      }
                      onClick={() => updateAnswer(question.id, option.label)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              ) : null}
              <Input
                value={answers[question.id] ?? ""}
                onChange={(event) =>
                  updateAnswer(question.id, event.target.value)
                }
                placeholder={copy.answerPlaceholder}
                aria-label={question.question}
              />
            </div>
          ))}
          <div className="codex-plugin-approval-actions">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => submitDecision("accept")}
            >
              {busy ? <Loader size={14} aria-hidden /> : null}
              {copy.submitAnswers}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => submitDecision("decline")}
            >
              {copy.decline}
            </Button>
          </div>
        </div>
      ) : (
        <div className="codex-plugin-approval-actions">
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => submitDecision("accept")}
          >
            {busy ? <Loader size={14} aria-hidden /> : null}
            {copy.accept}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => submitDecision("accept_for_session")}
          >
            {copy.acceptForSession}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => submitDecision("decline")}
          >
            {copy.decline}
          </Button>
        </div>
      )}
    </section>
  );
}
