import { useState } from "react";
import {
  Button,
  Input,
  Select,
  StyleSheet,
  Text,
  TextInput,
  View,
  spacing,
  typography,
  useThemeColors,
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

interface ComposerNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

export function ComposerNative({ model, copy }: ComposerNativeProps) {
  const { colors } = useThemeColors();
  const [prompt, setPrompt] = useState("");
  const [cwdDraft, setCwdDraft] = useState("");
  const [selectedModel, setSelectedModel] = useState(defaultSentinel);
  const [sandbox, setSandbox] = useState<CodexSandboxMode>("workspace-write");
  const [approvalPolicy, setApprovalPolicy] =
    useState<CodexApprovalPolicy>("on-request");

  const threadRead = model.conversation.threadRead;
  const isRunning = threadRead?.activeTurn?.state === "running";

  const modelOptions = [
    {
      value: defaultSentinel,
      label: model.models.data?.defaultModel ?? copy.defaultOption,
    },
    ...(model.models.data?.models ?? []).map((entry) => ({
      value: entry.id,
      label: entry.displayName,
    })),
  ];

  const submitPrompt = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    const chosenModel =
      selectedModel === defaultSentinel ? undefined : selectedModel;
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
        model: chosenModel,
        sandbox,
        approvalPolicy,
      });
      if (ok) setPrompt("");
      return;
    }
    const ok = await model.conversation.startThread({
      prompt: trimmed,
      cwd: cwdDraft.trim() || undefined,
      model: chosenModel,
      sandbox,
      approvalPolicy,
    });
    if (ok) setPrompt("");
  };

  return (
    <View
      style={[
        styles.composer,
        { backgroundColor: colors.surface, borderTopColor: colors.separator },
      ]}
    >
      {model.conversation.error ? (
        <Text
          accessibilityRole="alert"
          style={[typography.caption, { color: colors.error }]}
        >
          {model.conversation.error}
        </Text>
      ) : null}

      {!model.selectedThreadId ? (
        <Input
          value={cwdDraft}
          onChangeText={setCwdDraft}
          placeholder={copy.workspaceDirPlaceholder}
          size="sm"
        />
      ) : null}

      <View style={styles.selectGrid}>
        <Select
          label={copy.modelLabel}
          value={selectedModel}
          options={modelOptions}
          onChange={setSelectedModel}
          style={styles.selectCell}
        />
        <Select
          label={copy.sandboxLabel}
          value={sandbox}
          options={[
            { value: "read-only", label: sandboxLabel(copy, "read-only") },
            {
              value: "workspace-write",
              label: sandboxLabel(copy, "workspace-write"),
            },
            {
              value: "danger-full-access",
              label: sandboxLabel(copy, "danger-full-access"),
            },
          ]}
          onChange={setSandbox}
          style={styles.selectCell}
        />
        <Select
          label={copy.approvalPolicyLabel}
          value={approvalPolicy}
          options={[
            {
              value: "untrusted",
              label: approvalPolicyLabel(copy, "untrusted"),
            },
            {
              value: "on-request",
              label: approvalPolicyLabel(copy, "on-request"),
            },
            { value: "never", label: approvalPolicyLabel(copy, "never") },
          ]}
          onChange={setApprovalPolicy}
          style={styles.selectCell}
        />
      </View>

      <TextInput
        multiline
        value={prompt}
        onChangeText={setPrompt}
        editable={model.available}
        placeholder={isRunning ? copy.steerPlaceholder : copy.promptPlaceholder}
        placeholderTextColor={colors.textPlaceholder}
        accessibilityLabel={isRunning ? copy.steer : copy.send}
        style={[
          styles.promptInput,
          {
            backgroundColor: colors.surfaceRaised,
            borderColor: colors.separatorStrong,
            color: colors.text,
          },
        ]}
      />

      <View style={styles.rowWrap}>
        {isRunning && threadRead ? (
          <Button
            size="sm"
            variant="danger"
            fullWidth={false}
            onPress={() =>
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
          size="sm"
          variant="primary"
          fullWidth={false}
          loading={model.conversation.sending}
          disabled={!model.available || !prompt.trim()}
          onPress={() => void submitPrompt()}
        >
          {isRunning ? copy.steer : copy.send}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  composer: { borderTopWidth: 1, padding: spacing.md, gap: spacing.sm },
  selectGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  selectCell: { flex: 1, minWidth: 110 },
  promptInput: {
    minHeight: 68,
    maxHeight: 140,
    borderWidth: 1,
    borderRadius: 8,
    padding: spacing.sm,
    textAlignVertical: "top",
  },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
