import { useState } from "react";
import {
  Button,
  Input,
  Pressable,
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
  folderBaseName,
  sandboxLabel,
  type CodexLabels,
} from "../shared/translations";

const defaultSentinel = "__default__";

interface ComposerNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
  mode: "hub" | "thread";
}

export function ComposerNative({ model, copy, mode }: ComposerNativeProps) {
  const { colors } = useThemeColors();
  const [prompt, setPrompt] = useState("");
  const [cwdDraft, setCwdDraft] = useState("");
  const [selectedModel, setSelectedModel] = useState(defaultSentinel);
  const [sandbox, setSandbox] = useState<CodexSandboxMode>("workspace-write");
  const [approvalPolicy, setApprovalPolicy] =
    useState<CodexApprovalPolicy>("on-request");
  const [optionsOpen, setOptionsOpen] = useState(false);

  const threadRead = model.conversation.threadRead;
  const isRunning =
    mode === "thread" && threadRead?.activeTurn?.state === "running";

  const modelOptions = [
    {
      value: defaultSentinel,
      label: model.models.data?.defaultModel ?? copy.defaultOption,
    },
    ...(model.models.data?.models ?? [])
      .filter((entry) => entry.id !== model.models.data?.defaultModel)
      .map((entry) => ({
        value: entry.id,
        label: entry.displayName,
      })),
  ];

  const modelLabel =
    modelOptions.find((entry) => entry.value === selectedModel)?.label ??
    copy.defaultOption;
  const summaryText = [
    mode === "hub" && cwdDraft.trim() ? folderBaseName(cwdDraft.trim()) : null,
    modelLabel,
    sandboxLabel(copy, sandbox),
    approvalPolicyLabel(copy, approvalPolicy),
  ]
    .filter(Boolean)
    .join(" · ");

  const submitPrompt = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setOptionsOpen(false);
    const chosenModel =
      selectedModel === defaultSentinel ? undefined : selectedModel;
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
        mode === "hub" ? styles.hubCard : styles.threadComposer,
        {
          backgroundColor: colors.surfaceRaised,
          borderColor: colors.separatorStrong,
        },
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

      <TextInput
        multiline
        value={prompt}
        onChangeText={setPrompt}
        editable={model.available}
        placeholder={
          isRunning
            ? copy.steerPlaceholder
            : mode === "hub"
              ? copy.hubPromptPlaceholder
              : copy.threadPromptPlaceholder
        }
        placeholderTextColor={colors.textPlaceholder}
        accessibilityLabel={isRunning ? copy.steer : copy.send}
        style={[
          styles.promptInput,
          { color: colors.text },
        ]}
      />

      {optionsOpen ? (
        <View
          style={[styles.optionsDrawer, { borderTopColor: colors.separator }]}
        >
          {mode === "hub" ? (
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
        </View>
      ) : null}

      <View style={styles.footerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.composerOptions}
          onPress={() => setOptionsOpen((current) => !current)}
          style={styles.optionsTrigger}
        >
          <Text
            numberOfLines={1}
            style={[typography.footnote, { color: colors.textTertiary }]}
          >
            {summaryText} {optionsOpen ? "▴" : "▾"}
          </Text>
        </Pressable>

        <View style={styles.rowWrap}>
          {isRunning && threadRead ? (
            <Button
              size="sm"
              variant="ghost"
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
    </View>
  );
}

const styles = StyleSheet.create({
  hubCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: spacing.md,
    gap: spacing.sm,
  },
  threadComposer: {
    borderTopWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  optionsDrawer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  selectGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  selectCell: { flex: 1, minWidth: 110 },
  promptInput: {
    minHeight: 44,
    maxHeight: 140,
    textAlignVertical: "top",
    fontSize: 14,
    lineHeight: 20,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  optionsTrigger: { flex: 1, paddingVertical: 4 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});
