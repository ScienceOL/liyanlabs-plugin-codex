import { useEffect, useMemo, useState } from "react";
import {
  Button,
  FieldGroup,
  Input,
  Loader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@liyanlabs/plugin-ui";
import type {
  CodexApprovalPolicy,
  CodexSandboxMode,
} from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  approvalPolicyLabel,
  sandboxLabel,
  type CodexLabels,
} from "../shared/translations";

const defaultSentinel = "__default__";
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
}

export function ComposerBar({ model, copy }: ComposerBarProps) {
  const [prompt, setPrompt] = useState("");
  const [cwdDraft, setCwdDraft] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [selectedEffort, setSelectedEffort] = useState("");
  const [sandbox, setSandbox] = useState<CodexSandboxMode>("workspace-write");
  const [approvalPolicy, setApprovalPolicy] =
    useState<CodexApprovalPolicy>("on-request");
  const [profile, setProfile] = useState("");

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
  const isRunning = threadRead?.activeTurn?.state === "running";

  useEffect(() => {
    if (!model.selectedThreadId && model.threadQuery.cwd && !cwdDraft) {
      setCwdDraft(model.threadQuery.cwd);
    }
  }, [cwdDraft, model.selectedThreadId, model.threadQuery.cwd]);

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    if (threadRead && isRunning && threadRead.activeTurn) {
      const ok = await model.conversation.steerTurn(
        threadRead.thread.id,
        threadRead.activeTurn.turnId,
        trimmed,
      );
      if (ok) setPrompt("");
      return;
    }
    if (model.selectedThreadId && threadRead) {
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

  return (
    <div className="codex-plugin-composer">
      {model.conversation.error ? (
        <p role="alert" className="codex-plugin-chip" data-tone="error">
          {model.conversation.error}
        </p>
      ) : null}

      {!model.selectedThreadId ? (
        <FieldGroup label={copy.workspaceDir} htmlFor="codex-cwd-input">
          <Input
            id="codex-cwd-input"
            value={cwdDraft}
            onChange={(event) => setCwdDraft(event.target.value)}
            placeholder={copy.workspaceDirPlaceholder}
          />
        </FieldGroup>
      ) : null}

      <div className="codex-plugin-composer-options">
        <Select
          value={selectedModel || defaultSentinel}
          onValueChange={(value) =>
            setSelectedModel(value === defaultSentinel ? "" : value)
          }
        >
          <SelectTrigger size="sm" aria-label={copy.modelLabel}>
            <SelectValue placeholder={copy.modelLabel} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={defaultSentinel}>
              {copy.modelLabel}:{" "}
              {model.models.data?.defaultModel ?? copy.defaultOption}
            </SelectItem>
            {modelList.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={selectedEffort || defaultSentinel}
          onValueChange={(value) =>
            setSelectedEffort(value === defaultSentinel ? "" : value)
          }
        >
          <SelectTrigger size="sm" aria-label={copy.effortLabel}>
            <SelectValue placeholder={copy.effortLabel} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={defaultSentinel}>
              {copy.effortLabel}: {copy.defaultOption}
            </SelectItem>
            {efforts.map((effort) => (
              <SelectItem key={effort} value={effort}>
                {effort}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={sandbox}
          onValueChange={(value) => setSandbox(value as CodexSandboxMode)}
        >
          <SelectTrigger size="sm" aria-label={copy.sandboxLabel}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sandboxOptions.map((option) => (
              <SelectItem key={option} value={option}>
                {sandboxLabel(copy, option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={approvalPolicy}
          onValueChange={(value) =>
            setApprovalPolicy(value as CodexApprovalPolicy)
          }
        >
          <SelectTrigger size="sm" aria-label={copy.approvalPolicyLabel}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {policyOptions.map((option) => (
              <SelectItem key={option} value={option}>
                {approvalPolicyLabel(copy, option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {!model.selectedThreadId && activeHome && activeHome.profiles.length > 0 ? (
          <Select
            value={profile || defaultSentinel}
            onValueChange={(value) =>
              setProfile(value === defaultSentinel ? "" : value)
            }
          >
            <SelectTrigger size="sm" aria-label={copy.profileLabel}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={defaultSentinel}>
                {copy.profileLabel}: {copy.defaultOption}
              </SelectItem>
              {activeHome.profiles.map((entry) => (
                <SelectItem key={entry} value={entry}>
                  {entry}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      <Textarea
        rows={3}
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            void handleSubmit();
          }
        }}
        placeholder={isRunning ? copy.steerPlaceholder : copy.promptPlaceholder}
        aria-label={isRunning ? copy.steer : copy.send}
        disabled={!model.available}
      />

      <div className="codex-plugin-composer-footer">
        <span className="codex-plugin-muted">
          {isRunning ? copy.statusRunning : (activeHome?.label ?? "")}
        </span>
        <div className="codex-plugin-approval-actions">
          {isRunning && threadRead ? (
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
          <Button
            type="button"
            size="sm"
            disabled={
              !model.available || model.conversation.sending || !prompt.trim()
            }
            onClick={() => void handleSubmit()}
          >
            {model.conversation.sending ? <Loader size={14} aria-hidden /> : null}
            {isRunning ? copy.steer : copy.send}
          </Button>
        </div>
      </div>
    </div>
  );
}
