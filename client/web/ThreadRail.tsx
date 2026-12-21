import { useState } from "react";
import {
  Button,
  Input,
  Loader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@liyanlabs/plugin-ui";
import type { CodexThreadSummary } from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  formatTokens,
  shortWorkspacePath,
  threadStatusLabel,
  type CodexLabels,
} from "../shared/translations";

const allWorkspacesSentinel = "__all__";

interface ThreadRailProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
  onSelectThread: (threadId: string) => void;
}

function statusTone(
  status: CodexThreadSummary["status"],
): "busy" | "warn" | "error" | undefined {
  if (status === "running") return "busy";
  if (status === "external_active") return "warn";
  if (status === "error") return "error";
  return undefined;
}

export function ThreadRail({ model, copy, onSelectThread }: ThreadRailProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const startRename = (thread: CodexThreadSummary) => {
    setRenamingId(thread.id);
    setRenameDraft(thread.title);
  };

  const commitRename = async (threadId: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) return;
    const ok = await model.manageThread(threadId, "rename", trimmed);
    if (ok) {
      setRenamingId(null);
      setRenameDraft("");
    }
  };

  return (
    <aside className="codex-plugin-rail" aria-label={copy.tabsThreads}>
      <div className="codex-plugin-rail-controls">
        <Input
          type="search"
          value={model.threadQuery.search}
          onChange={(event) =>
            model.setThreadQuery((current) => ({
              ...current,
              search: event.target.value,
            }))
          }
          onClear={() =>
            model.setThreadQuery((current) => ({ ...current, search: "" }))
          }
          placeholder={copy.searchPlaceholder}
          aria-label={copy.searchPlaceholder}
        />
        <div className="codex-plugin-filter-row" role="group">
          <button
            type="button"
            className="codex-plugin-pill-btn"
            aria-pressed={!model.threadQuery.archived}
            onClick={() =>
              model.setThreadQuery((current) => ({
                ...current,
                archived: false,
              }))
            }
          >
            {copy.activeThreads}
          </button>
          <button
            type="button"
            className="codex-plugin-pill-btn"
            aria-pressed={model.threadQuery.archived}
            onClick={() =>
              model.setThreadQuery((current) => ({
                ...current,
                archived: true,
              }))
            }
          >
            {copy.archivedThreads}
          </button>
        </div>
        {model.threadsList.workspaces.length > 0 ? (
          <Select
            value={model.threadQuery.cwd || allWorkspacesSentinel}
            onValueChange={(value) =>
              model.setThreadQuery((current) => ({
                ...current,
                cwd: value === allWorkspacesSentinel ? "" : value,
              }))
            }
          >
            <SelectTrigger size="sm" aria-label={copy.workspaceDir}>
              <SelectValue placeholder={copy.allWorkspaces} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={allWorkspacesSentinel}>
                {copy.allWorkspaces}
              </SelectItem>
              {model.threadsList.workspaces.map((workspace) => (
                <SelectItem key={workspace} value={workspace}>
                  {shortWorkspacePath(workspace)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      <div className="codex-plugin-rail-list">
        {model.threadsList.error ? (
          <p role="alert" className="codex-plugin-muted">
            {model.threadsList.error}
          </p>
        ) : null}
        {model.threadsList.loading && model.threadsList.threads.length === 0 ? (
          <div className="codex-plugin-thread-meta">
            <Loader size={14} aria-hidden />
            <span>{copy.loadingThreads}</span>
          </div>
        ) : null}
        {!model.threadsList.loading && model.threadsList.threads.length === 0 ? (
          <p className="codex-plugin-muted">{copy.noThreads}</p>
        ) : null}
        {model.threadsList.threads.map((thread) => {
          const selected = model.selectedThreadId === thread.id;
          const busy = model.managingThreadId === thread.id;
          const tone = statusTone(thread.status);
          return (
            <article
              key={thread.id}
              className="codex-plugin-thread-card"
              data-selected={selected ? "true" : "false"}
            >
              {renamingId === thread.id ? (
                <div className="codex-plugin-rename-row">
                  <Input
                    value={renameDraft}
                    onChange={(event) => setRenameDraft(event.target.value)}
                    placeholder={copy.renamePlaceholder}
                    aria-label={copy.renamePlaceholder}
                  />
                  <Button
                    type="button"
                    size="xs"
                    disabled={busy}
                    onClick={() => void commitRename(thread.id)}
                  >
                    {copy.save}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setRenamingId(null)}
                  >
                    {copy.cancel}
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  className="codex-plugin-thread-select"
                  onClick={() => onSelectThread(thread.id)}
                >
                  <span className="codex-plugin-thread-title">
                    {thread.title || copy.untitledThread}
                  </span>
                  {thread.preview ? (
                    <span className="codex-plugin-thread-preview">
                      {thread.preview}
                    </span>
                  ) : null}
                  <div className="codex-plugin-thread-meta">
                    {tone ? (
                      <span className="codex-plugin-chip" data-tone={tone}>
                        {threadStatusLabel(copy, thread.status)}
                      </span>
                    ) : null}
                    {thread.cwd ? (
                      <span className="codex-plugin-chip codex-plugin-mono">
                        {shortWorkspacePath(thread.cwd)}
                      </span>
                    ) : null}
                    {thread.model ? (
                      <span className="codex-plugin-chip">
                        {thread.model}
                        {thread.modelProvider ? ` · ${thread.modelProvider}` : ""}
                      </span>
                    ) : null}
                    {thread.tokensUsed > 0 ? (
                      <span className="codex-plugin-mono">
                        {formatTokens(thread.tokensUsed)} {copy.tokensLabel}
                      </span>
                    ) : null}
                  </div>
                </button>
              )}
              {selected && renamingId !== thread.id ? (
                <div className="codex-plugin-thread-actions">
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => startRename(thread)}
                  >
                    {copy.rename}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      void model.manageThread(
                        thread.id,
                        thread.archived ? "unarchive" : "archive",
                      )
                    }
                  >
                    {thread.archived ? copy.unarchive : copy.archive}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void model.manageThread(thread.id, "fork")}
                  >
                    {copy.fork}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void model.deleteThread(thread.id)}
                  >
                    {copy.deleteAction}
                  </Button>
                </div>
              ) : null}
            </article>
          );
        })}
        {model.threadsList.nextCursor ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={model.threadsList.loadingMore}
            onClick={() => void model.threadsList.loadMore()}
          >
            {model.threadsList.loadingMore ? <Loader size={14} aria-hidden /> : null}
            {copy.loadMore}
          </Button>
        ) : null}
      </div>
    </aside>
  );
}
