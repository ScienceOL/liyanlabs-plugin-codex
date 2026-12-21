import { Button, Loader } from "@liyanlabs/plugin-ui";
import type { CodexWorkspaceModel } from "../shared/hooks";
import { formatTokens, type CodexLabels } from "../shared/translations";
import { ApprovalCard } from "./ApprovalCard";
import { ComposerBar } from "./ComposerBar";
import { TurnItemView } from "./TurnItemView";

interface ConversationPaneProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

export function ConversationPane({ model, copy }: ConversationPaneProps) {
  const threadRead = model.conversation.threadRead;
  const isRunning = threadRead?.activeTurn?.state === "running";

  return (
    <main className="codex-plugin-main" aria-label={copy.tabsChat}>
      {threadRead ? (
        <div className="codex-plugin-main-header">
          <div className="codex-plugin-main-title">
            <h3>{threadRead.thread.title || copy.untitledThread}</h3>
            <div className="codex-plugin-thread-meta">
              {threadRead.thread.cwd ? (
                <span className="codex-plugin-mono">
                  {threadRead.thread.cwd}
                </span>
              ) : null}
              {threadRead.thread.model ? (
                <span className="codex-plugin-chip">
                  {threadRead.thread.model}
                </span>
              ) : null}
              {threadRead.thread.tokensUsed > 0 ? (
                <span className="codex-plugin-mono">
                  {formatTokens(threadRead.thread.tokensUsed)}{" "}
                  {copy.tokensLabel}
                </span>
              ) : null}
            </div>
          </div>
          {isRunning ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() =>
                void model.conversation.interruptTurn(
                  threadRead.thread.id,
                  threadRead.activeTurn?.turnId,
                )
              }
            >
              {copy.interrupt}
            </Button>
          ) : null}
        </div>
      ) : null}

      {threadRead?.thread.activeExternal ? (
        <div className="codex-plugin-banner" data-tone="warn" role="status">
          <span>{copy.externalActiveNotice}</span>
        </div>
      ) : null}

      <div className="codex-plugin-timeline">
        {model.conversation.loading && !threadRead ? (
          <div className="codex-plugin-thread-meta">
            <Loader size={16} aria-hidden />
            <span>{copy.loadingThread}</span>
          </div>
        ) : null}

        {!model.selectedThreadId ? (
          <div className="codex-plugin-empty">
            <h3>{copy.emptyConversationTitle}</h3>
            <p className="codex-plugin-muted">{copy.emptyConversationHint}</p>
          </div>
        ) : null}

        {threadRead?.hasMore ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={model.conversation.loadingEarlier}
            onClick={() => void model.conversation.loadEarlierTurns()}
          >
            {model.conversation.loadingEarlier ? (
              <Loader size={14} aria-hidden />
            ) : null}
            {copy.loadEarlier}
          </Button>
        ) : null}

        {threadRead?.turns.map((turn) => (
          <div key={turn.id} className="codex-plugin-turn">
            {turn.items.map((item) => (
              <TurnItemView key={item.id} item={item} copy={copy} />
            ))}
            {turn.usage ? (
              <div className="codex-plugin-turn-meta codex-plugin-mono">
                <span>
                  {formatTokens(turn.usage.totalTokens)} {copy.tokensLabel}
                </span>
                {turn.model ? <span>· {turn.model}</span> : null}
                {turn.status === "running" ? (
                  <Loader size={12} aria-hidden />
                ) : null}
              </div>
            ) : turn.status === "running" ? (
              <div className="codex-plugin-turn-meta">
                <Loader size={12} aria-hidden />
                <span>{copy.statusRunning}</span>
              </div>
            ) : null}
          </div>
        ))}

        {threadRead?.pendingApprovals.map((approval) => (
          <ApprovalCard
            key={approval.approvalId}
            approval={approval}
            copy={copy}
            busy={
              model.conversation.resolvingApprovalId === approval.approvalId
            }
            onRespond={model.conversation.respondApproval}
          />
        ))}
      </div>

      <ComposerBar model={model} copy={copy} />
    </main>
  );
}
