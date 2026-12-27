import { Loader } from "@liyanlabs/plugin-ui";
import type { CodexWorkspaceModel } from "../shared/hooks";
import type { CodexLabels } from "../shared/translations";
import { ApprovalCard } from "./ApprovalCard";
import { ComposerBar } from "./ComposerBar";
import { TurnItemView } from "./TurnItemView";

interface ConversationPaneProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

export function ConversationPane({ model, copy }: ConversationPaneProps) {
  const threadRead = model.conversation.threadRead;

  return (
    <main className="codex-plugin-thread-view" aria-label={copy.tabsChat}>
      {threadRead?.thread.activeExternal ? (
        <div className="codex-plugin-banner" data-tone="warn" role="status">
          <span>{copy.externalActiveNotice}</span>
        </div>
      ) : null}

      <div className="codex-plugin-timeline">
        <div className="codex-plugin-reading-col">
          {model.conversation.loading && !threadRead ? (
            <div className="codex-plugin-thread-meta">
              <Loader size={15} aria-hidden />
              <span>{copy.loadingThread}</span>
            </div>
          ) : null}

          {threadRead?.hasMore ? (
            <button
              type="button"
              className="codex-plugin-load-more"
              disabled={model.conversation.loadingEarlier}
              onClick={() => void model.conversation.loadEarlierTurns()}
            >
              {model.conversation.loadingEarlier ? (
                <Loader size={13} aria-hidden />
              ) : null}
              <span>{copy.loadEarlier}</span>
            </button>
          ) : null}

          {threadRead?.turns.map((turn) => (
            <div key={turn.id} className="codex-plugin-turn">
              {turn.items.map((item) => (
                <TurnItemView key={item.id} item={item} copy={copy} />
              ))}
              {turn.status === "running" ? (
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
      </div>

      <div className="codex-plugin-thread-composer-wrap">
        <div className="codex-plugin-thread-composer-inner">
          <ComposerBar model={model} copy={copy} mode="thread" />
        </div>
      </div>
    </main>
  );
}
