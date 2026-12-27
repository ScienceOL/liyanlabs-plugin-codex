import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, Loader } from "@liyanlabs/plugin-ui";
import type {
  CodexApprovalPolicy,
  CodexSandboxMode,
} from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  approvalPolicyLabel,
  folderBaseName,
  sandboxLabel,
  shortWorkspacePath,
  type CodexLabels,
} from "../shared/translations";

const sandboxOptions: readonly CodexSandboxMode[] = [
  "read-only",
  "workspace-write",
  "danger-full-access",
];
const policyOptions: readonly CodexApprovalPolicy[] = [
  "untrusted",
  "on-request",
  "never",
];

interface ComposerBarProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
  mode: "hub" | "thread";
}

export function ComposerBar({ model, copy, mode }: ComposerBarProps) {
  const [prompt, setPrompt] = useState("");
  const [cwdDraft, setCwdDraft] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [selectedEffort, setSelectedEffort] = useState("");
  const [sandbox, setSandbox] = useState<CodexSandboxMode>("workspace-write");
  const [approvalPolicy, setApprovalPolicy] =
    useState<CodexApprovalPolicy>("on-request");
  const [profile, setProfile] = useState("");
  const [openMenu, setOpenMenu] = useState<"cwd" | "options" | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  const activeHome = useMemo(
    () => model.homes.find((home) => home.homeId === model.activeHomeId),
    [model.activeHomeId, model.homes],
  );
  const modelList = model.models.data?.models ?? [];
  const activeModelInfo = useMemo(
    () =>
      modelList.find(
        (entry) =>
          entry.id === (selectedModel || model.models.data?.defaultModel || ""),
      ),
    [model.models.data?.defaultModel, modelList, selectedModel],
  );
  const efforts = activeModelInfo?.efforts ?? ["low", "medium", "high"];
  const threadRead = model.conversation.threadRead;
  const isRunning =
    mode === "thread" && threadRead?.activeTurn?.state === "running";

  useEffect(() => {
    if (mode === "hub" && model.threadQuery.cwd && !cwdDraft) {
      setCwdDraft(model.threadQuery.cwd);
    }
  }, [cwdDraft, mode, model.threadQuery.cwd]);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setOpenMenu(null);
    if (mode === "thread" && threadRead && isRunning && threadRead.activeTurn) {
      const ok = await model.conversation.steerTurn(
        threadRead.thread.id,
        threadRead.activeTurn.turnId,
        trimmed,
      );
      if (ok) setPrompt("");
      return;
    }
    if (mode === "thread" && model.selectedThreadId && threadRead) {
      const ok = await model.conversation.sendTurn({
        threadId: threadRead.thread.id,
        prompt: trimmed,
        model: selectedModel || undefined,
        effort: selectedEffort || undefined,
        sandbox,
        approvalPolicy,
      });
      if (ok) setPrompt("");
      return;
    }
    const ok = await model.conversation.startThread({
      prompt: trimmed,
      cwd: cwdDraft.trim() || undefined,
      model: selectedModel || undefined,
      effort: selectedEffort || undefined,
      sandbox,
      approvalPolicy,
      profile: profile || undefined,
    });
    if (ok) setPrompt("");
  };

  const displayModel =
    activeModelInfo?.displayName ||
    selectedModel ||
    model.models.data?.defaultModel ||
    copy.defaultOption;
  const optionsSummary = [
    displayModel,
    selectedEffort || null,
    sandboxLabel(copy, sandbox),
    approvalPolicyLabel(copy, approvalPolicy),
  ]
    .filter(Boolean)
    .join(" · ");
  const cwdLabel = cwdDraft.trim()
    ? folderBaseName(cwdDraft.trim())
    : model.threadsList.workspaces[0]
      ? folderBaseName(model.threadsList.workspaces[0])
      : copy.defaultWorkspace;

  return (
    <div className="codex-plugin-composer-box" data-mode={mode} ref={boxRef}>
      {model.conversation.error ? (
        <div role="alert" className="codex-plugin-inline-alert">
          {model.conversation.error}
        </div>
      ) : null}

      <textarea
        className="codex-plugin-composer-textarea"
        rows={2}
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            void handleSubmit();
          }
        }}
        placeholder={
          isRunning
            ? copy.steerPlaceholder
            : mode === "hub"
              ? copy.hubPromptPlaceholder
              : copy.threadPromptPlaceholder
        }
        aria-label={isRunning ? copy.steer : copy.send}
        disabled={!model.available}
      />

      <div className="codex-plugin-composer-bar">
        <div className="codex-plugin-composer-meta">
          {mode === "hub" ? (
            <button
              type="button"
              className="codex-plugin-meta-chip"
              data-open={openMenu === "cwd" ? "true" : "false"}
              aria-label={copy.workspaceDir}
              aria-expanded={openMenu === "cwd"}
              title={cwdDraft.trim() || copy.workspaceDir}
              onClick={() =>
                setOpenMenu((current) => (current === "cwd" ? null : "cwd"))
              }
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                aria-hidden
              >
                <path
                  d="M2.5 4.5h4l1.2 1.3h5.8v6.2H2.5z"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{cwdLabel}</span>
            </button>
          ) : null}

          <button
            type="button"
            className="codex-plugin-meta-chip"
            data-open={openMenu === "options" ? "true" : "false"}
            aria-label={copy.composerOptions}
            aria-expanded={openMenu === "options"}
            onClick={() =>
              setOpenMenu((current) =>
                current === "options" ? null : "options",
              )
            }
          >
            <span>{optionsSummary}</span>
            <svg
              width="10"
              height="10"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden
            >
              <path
                d="M3 4.5l3 3 3-3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        <div className="codex-plugin-send-group">
          {isRunning && threadRead ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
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
          {isRunning ? (
            <button
              type="button"
              className="codex-plugin-steer-btn"
              disabled={
                !model.available ||
                model.conversation.sending ||
                !prompt.trim()
              }
              onClick={() => void handleSubmit()}
            >
              {model.conversation.sending ? (
                <Loader size={12} aria-hidden />
              ) : null}
              {copy.steer}
            </button>
          ) : (
            <button
              type="button"
              className="codex-plugin-send-btn"
              aria-label={copy.send}
              title={copy.send}
              disabled={
                !model.available ||
                model.conversation.sending ||
                !prompt.trim()
              }
              onClick={() => void handleSubmit()}
            >
              {model.conversation.sending ? (
                <Loader size={13} aria-hidden />
              ) : (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden
                >
                  <path
                    d="M8 12.5V3.5M4 7.5L8 3.5l4 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </button>
          )}
        </div>
      </div>

      {mode === "hub" && openMenu === "cwd" ? (
        <div
          className="codex-plugin-popover codex-plugin-options-popover"
          role="dialog"
          aria-label={copy.workspaceDir}
        >
          <div className="codex-plugin-opt-group">
            <span className="codex-plugin-opt-label">{copy.workspaceDir}</span>
            <Input
              value={cwdDraft}
              onChange={(event) => setCwdDraft(event.target.value)}
              placeholder={copy.workspaceDirPlaceholder}
              aria-label={copy.workspaceDirPlaceholder}
            />
          </div>
          {model.threadsList.workspaces.length > 0 ? (
            <div className="codex-plugin-opt-group">
              <div className="codex-plugin-opt-pills">
                {model.threadsList.workspaces.slice(0, 8).map((workspace) => (
                  <button
                    key={workspace}
                    type="button"
                    className="codex-plugin-opt-pill codex-plugin-mono"
                    data-selected={cwdDraft === workspace ? "true" : "false"}
                    title={workspace}
                    onClick={() => {
                      setCwdDraft(workspace);
                      setOpenMenu(null);
                    }}
                  >
                    {shortWorkspacePath(workspace)}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {openMenu === "options" ? (
        <div
          className="codex-plugin-popover codex-plugin-options-popover"
          role="dialog"
          aria-label={copy.composerOptions}
        >
          <div className="codex-plugin-opt-group">
            <span className="codex-plugin-opt-label">{copy.modelLabel}</span>
            <div className="codex-plugin-opt-pills">
              <button
                type="button"
                className="codex-plugin-opt-pill"
                data-selected={!selectedModel ? "true" : "false"}
                onClick={() => setSelectedModel("")}
              >
                {model.models.data?.defaultModel ?? copy.defaultOption}
              </button>
              {modelList
                .filter((entry) => entry.id !== model.models.data?.defaultModel)
                .map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className="codex-plugin-opt-pill"
                    data-selected={selectedModel === entry.id ? "true" : "false"}
                    onClick={() => setSelectedModel(entry.id)}
                  >
                    {entry.displayName}
                  </button>
                ))}
            </div>
          </div>

          <div className="codex-plugin-opt-group">
            <span className="codex-plugin-opt-label">{copy.effortLabel}</span>
            <div className="codex-plugin-opt-pills">
              <button
                type="button"
                className="codex-plugin-opt-pill"
                data-selected={!selectedEffort ? "true" : "false"}
                onClick={() => setSelectedEffort("")}
              >
                {copy.defaultOption}
              </button>
              {efforts.map((effort) => (
                <button
                  key={effort}
                  type="button"
                  className="codex-plugin-opt-pill"
                  data-selected={selectedEffort === effort ? "true" : "false"}
                  onClick={() => setSelectedEffort(effort)}
                >
                  {effort}
                </button>
              ))}
            </div>
          </div>

          <div className="codex-plugin-opt-group">
            <span className="codex-plugin-opt-label">{copy.sandboxLabel}</span>
            <div className="codex-plugin-opt-pills">
              {sandboxOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="codex-plugin-opt-pill"
                  data-selected={sandbox === option ? "true" : "false"}
                  onClick={() => setSandbox(option)}
                >
                  {sandboxLabel(copy, option)}
                </button>
              ))}
            </div>
          </div>

          <div className="codex-plugin-opt-group">
            <span className="codex-plugin-opt-label">
              {copy.approvalPolicyLabel}
            </span>
            <div className="codex-plugin-opt-pills">
              {policyOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="codex-plugin-opt-pill"
                  data-selected={approvalPolicy === option ? "true" : "false"}
                  onClick={() => setApprovalPolicy(option)}
                >
                  {approvalPolicyLabel(copy, option)}
                </button>
              ))}
            </div>
          </div>

          {mode === "hub" && activeHome && activeHome.profiles.length > 0 ? (
            <div className="codex-plugin-opt-group">
              <span className="codex-plugin-opt-label">
                {copy.profileLabel}
              </span>
              <div className="codex-plugin-opt-pills">
                <button
                  type="button"
                  className="codex-plugin-opt-pill"
                  data-selected={!profile ? "true" : "false"}
                  onClick={() => setProfile("")}
                >
                  {copy.defaultOption}
                </button>
                {activeHome.profiles.map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    className="codex-plugin-opt-pill"
                    data-selected={profile === entry ? "true" : "false"}
                    onClick={() => setProfile(entry)}
                  >
                    {entry}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
