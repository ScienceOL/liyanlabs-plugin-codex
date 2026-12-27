import { useState } from "react";
import {
  Button,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import type { CodexThreadItem } from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import type { CodexLabels } from "../shared/translations";
import { ApprovalCardNative } from "./ApprovalCardNative";
import { ComposerNative } from "./ComposerNative";

interface ConversationNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

function singleLine(text: string | undefined): string {
  if (!text) return "";
  return text.replace(/\s+/g, " ").trim();
}

function TurnItemNative({
  item,
  copy,
}: {
  item: CodexThreadItem;
  copy: CodexLabels;
}) {
  const { colors } = useThemeColors();
  const [expanded, setExpanded] = useState(false);

  if (item.type === "user_message") {
    return (
      <View
        style={[
          styles.userBubble,
          {
            backgroundColor: colors.surfaceRaised,
            borderColor: colors.separator,
          },
        ]}
      >
        <Text selectable style={[typography.body, { color: colors.text }]}>
          {item.text ?? ""}
        </Text>
      </View>
    );
  }

  if (item.type === "agent_message") {
    return (
      <Text selectable style={[typography.body, { color: colors.text }]}>
        {item.text ?? ""}
      </Text>
    );
  }

  if (item.type === "error") {
    return (
      <View
        style={[
          styles.errorCard,
          { backgroundColor: colors.surfaceRaised, borderColor: colors.error },
        ]}
      >
        <Text
          selectable
          style={[typography.caption, { color: colors.error }]}
        >
          {copy.errorTitle}: {item.text ?? ""}
        </Text>
      </View>
    );
  }

  const kindLabel =
    item.type === "command"
      ? copy.commandTitle
      : item.type === "file_change"
        ? copy.fileChangeTitle
        : item.type === "reasoning"
          ? copy.reasoningTitle
          : item.type === "plan"
            ? copy.planTitle
            : copy.toolCallTitle;

  const previewText =
    item.type === "command"
      ? singleLine(item.command)
      : item.type === "file_change"
        ? item.path ?? ""
        : item.type === "tool_call"
          ? item.toolName ?? ""
          : singleLine(item.summary ?? item.text);

  const statusText =
    item.type === "command" && item.exitCode !== undefined
      ? item.exitCode === 0
        ? "✓ 0"
        : `✕ ${item.exitCode}`
      : item.status ?? "";

  const detailBody =
    item.type === "command"
      ? [item.command ? `$ ${item.command}` : "", item.output ?? ""]
          .filter(Boolean)
          .join("\n")
      : item.type === "tool_call"
        ? [
            item.arguments !== undefined
              ? typeof item.arguments === "string"
                ? item.arguments
                : JSON.stringify(item.arguments, null, 2)
              : "",
            item.result !== undefined
              ? typeof item.result === "string"
                ? item.result
                : JSON.stringify(item.result, null, 2)
              : "",
          ]
            .filter(Boolean)
            .join("\n")
      : item.diff ??
        item.output ??
        item.summary ??
        item.text ??
        "";

  return (
    <View style={styles.smallGap}>
      <Pressable
        accessibilityRole="button"
        onPress={() => detailBody && setExpanded((current) => !current)}
        style={styles.traceTrigger}
      >
        <Text
          style={[typography.caption, { color: colors.textTertiary }]}
        >
          {expanded ? "▾" : "▸"}
        </Text>
        <Text
          style={[typography.caption, { color: colors.textSecondary }]}
        >
          {kindLabel}
        </Text>
        {previewText ? (
          <Text
            numberOfLines={1}
            style={[
              typography.footnote,
              styles.tracePreview,
              { color: colors.textTertiary },
            ]}
          >
            {previewText}
          </Text>
        ) : null}
        {statusText ? (
          <Text
            style={[
              typography.footnote,
              {
                color:
                  item.type === "command" && item.exitCode === 0
                    ? colors.success
                    : item.type === "command" &&
                        item.exitCode !== undefined &&
                        item.exitCode !== 0
                      ? colors.error
                      : colors.textTertiary,
              },
            ]}
          >
            {statusText}
          </Text>
        ) : null}
      </Pressable>

      {expanded && detailBody ? (
        <Text
          selectable
          style={[
            styles.code,
            {
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.separator,
              color: colors.textSecondary,
            },
          ]}
        >
          {detailBody}
        </Text>
      ) : null}
    </View>
  );
}

export function ConversationNative({ model, copy }: ConversationNativeProps) {
  const { colors } = useThemeColors();
  const threadRead = model.conversation.threadRead;

  return (
    <View style={styles.fill}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {model.conversation.loading && !threadRead ? (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {copy.loadingThread}
          </Text>
        ) : null}

        {threadRead?.thread.activeExternal ? (
          <Text style={[typography.caption, { color: colors.warning }]}>
            {copy.externalActiveNotice}
          </Text>
        ) : null}

        {threadRead?.hasMore ? (
          <Button
            size="sm"
            variant="ghost"
            loading={model.conversation.loadingEarlier}
            onPress={() => void model.conversation.loadEarlierTurns()}
          >
            {copy.loadEarlier}
          </Button>
        ) : null}

        {threadRead?.turns.map((turn) => (
          <View key={turn.id} style={styles.sectionGap}>
            {turn.items.map((item) => (
              <TurnItemNative key={item.id} item={item} copy={copy} />
            ))}
            {turn.status === "running" ? (
              <Text
                style={[typography.footnote, { color: colors.textTertiary }]}
              >
                {copy.statusRunning}…
              </Text>
            ) : null}
          </View>
        ))}

        {threadRead?.pendingApprovals.map((approval) => (
          <ApprovalCardNative
            key={approval.approvalId}
            approval={approval}
            copy={copy}
            busy={
              model.conversation.resolvingApprovalId === approval.approvalId
            }
            onRespond={model.conversation.respondApproval}
          />
        ))}
      </ScrollView>

      <ComposerNative model={model} copy={copy} mode="thread" />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md },
  sectionGap: { gap: spacing.sm },
  smallGap: { gap: spacing.xs },
  userBubble: {
    alignSelf: "flex-end",
    maxWidth: "85%",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  errorCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: spacing.sm,
  },
  traceTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  tracePreview: {
    flex: 1,
    fontFamily: "monospace",
  },
  code: {
    fontFamily: "monospace",
    fontSize: 12,
    padding: spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
    marginLeft: spacing.md,
  },
});
