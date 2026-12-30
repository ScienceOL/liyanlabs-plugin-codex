import { useEffect, useLayoutEffect, useRef } from "react";
import { Loader } from "@liyanlabs/plugin-ui";
import type { CodexWorkspaceModel } from "../shared/hooks";
import { groupTurnItems } from "../shared/traceGroup";
import type { CodexLabels } from "../shared/translations";
import { ApprovalCard } from "./ApprovalCard";
import { ComposerBar } from "./ComposerBar";
import { TraceGroupView, TurnItemView } from "./TurnItemView";

interface ConversationPaneProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

export function ConversationPane({ model, copy }: ConversationPaneProps) {
  const threadRead = model.conversation.threadRead;
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledThreadRef = useRef<string | null>(null);
  const prependAnchorRef = useRef<{
    scrollHeight: number;
    scrollTop: number;
  } | null>(null);
  const wasNearBottomRef = useRef(true);

  const threadId = threadRead?.thread.id ?? null;
  const turns = threadRead?.turns ?? [];
  const lastTurn = turns[turns.length - 1];
  const lastItem = lastTurn?.items[lastTurn.items.length - 1];
  const tailSignature = lastTurn
    ? `${lastTurn.id}:${lastTurn.items.length}:${lastItem?.text?.length ?? 0}:${lastItem?.output?.length ?? 0}`
    : "";

  const handleScroll = () => {
    const el = timelineRef.current;
    if (!el) return;
    wasNearBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  const handleLoadEarlier = () => {
    const el = timelineRef.current;
    if (el) {
      prependAnchorRef.current = {
        scrollHeight: el.scrollHeight,
        scrollTop: el.scrollTop,
      };
    }
    void model.conversation.loadEarlierTurns();
  };

  useLayoutEffect(() => {
    const el = timelineRef.current;
    const anchor = prependAnchorRef.current;
    if (!el || !anchor || model.conversation.loadingEarlier) return;
    const delta = el.scrollHeight - anchor.scrollHeight;
    if (delta > 0) {
      el.scrollTop = anchor.scrollTop + delta;
    }
    prependAnchorRef.current = null;
  }, [turns.length, model.conversation.loadingEarlier]);

  useEffect(() => {
    const el = timelineRef.current;
    if (!el || !threadId) return;
    if (lastScrolledThreadRef.current !== threadId) {
      lastScrolledThreadRef.current = threadId;
      wasNearBottomRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (wasNearBottomRef.current && !prependAnchorRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [threadId, tailSignature]);

  const earliestIndex = turns[0]?.index ?? 0;
  const loadEarlierLabel =
    earliestIndex > 0
      ? `${copy.loadEarlier} (${earliestIndex} ${copy.earlierTurnsSuffix})`
      : copy.loadEarlier;

  return (
    <main className="codex-plugin-thread-view" aria-label={copy.tabsChat}>
      {threadRead?.thread.activeExternal ? (
        <div className="codex-plugin-banner" data-tone="warn" role="status">
          <span>{copy.externalActiveNotice}</span>
        </div>
      ) : null}

      <div
        ref={timelineRef}
        className="codex-plugin-timeline"
        onScroll={handleScroll}
      >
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
              onClick={handleLoadEarlier}
            >
              {model.conversation.loadingEarlier ? (
                <Loader size={13} aria-hidden />
              ) : null}
              <span>{loadEarlierLabel}</span>
            </button>
          ) : null}

          {threadRead && !model.conversation.loading && turns.length === 0 ? (
            <div className="codex-plugin-thread-empty">
              {copy.emptyThreadHistory}
            </div>
          ) : null}

          {turns.map((turn) => {
            const segments = groupTurnItems(turn.items);
            return (
              <div key={turn.id} className="codex-plugin-turn">
                {segments.map((segment) =>
                  segment.kind === "trace_group" ? (
                    <TraceGroupView
                      key={segment.id}
                      items={segment.items}
                      copy={copy}
                    />
                  ) : (
                    <TurnItemView
                      key={segment.item.id}
                      item={segment.item}
                      copy={copy}
                    />
                  ),
                )}
                {turn.status === "running" ? (
                  <div className="codex-plugin-turn-meta">
                    <Loader size={12} aria-hidden />
                    <span>{copy.statusRunning}</span>
                  </div>
                ) : null}
              </div>
            );
          })}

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
