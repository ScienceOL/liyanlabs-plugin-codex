import {
  Button,
  ScrollView,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import type { CodexWorkspaceModel } from "../shared/hooks";
import { formatTokens, type CodexLabels } from "../shared/translations";
import { ApprovalCardNative } from "./ApprovalCardNative";
import { ComposerNative } from "./ComposerNative";

interface ConversationNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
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
        {threadRead ? (
          <View style={styles.smallGap}>
            <Text style={[typography.bodySemibold, { color: colors.text }]}>
              {threadRead.thread.title || copy.untitledThread}
            </Text>
            {threadRead.thread.cwd ? (
              <Text
                style={[typography.footnote, { color: colors.textTertiary }]}
              >
                {threadRead.thread.cwd}
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={styles.smallGap}>
            <Text style={[typography.bodySemibold, { color: colors.text }]}>
              {copy.emptyConversationTitle}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {copy.emptyConversationHint}
            </Text>
          </View>
        )}

        {threadRead?.thread.activeExternal ? (
          <Text style={[typography.caption, { color: colors.warning }]}>
            {copy.externalActiveNotice}
          </Text>
        ) : null}

        {threadRead?.hasMore ? (
          <Button
            size="sm"
            variant="secondary"
            loading={model.conversation.loadingEarlier}
            onPress={() => void model.conversation.loadEarlierTurns()}
          >
            {copy.loadEarlier}
          </Button>
        ) : null}

        {threadRead?.turns.map((turn) => (
          <View key={turn.id} style={styles.sectionGap}>
            {turn.items.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.card,
                  {
                    backgroundColor:
                      item.type === "user_message"
                        ? colors.accentContainer
                        : colors.surfaceRaised,
                    borderColor: colors.separator,
                  },
                ]}
              >
                {item.type !== "user_message" &&
                item.type !== "agent_message" ? (
                  <Text
                    style={[
                      typography.footnote,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {item.type === "command"
                      ? `${copy.commandTitle}${item.exitCode !== undefined ? ` (${item.exitCode})` : ""}`
                      : item.type === "file_change"
                        ? `${copy.fileChangeTitle}${item.path ? ` · ${item.path}` : ""}`
                        : item.type === "reasoning"
                          ? copy.reasoningTitle
                          : item.type === "error"
                            ? copy.errorTitle
                            : item.toolName || item.type}
                  </Text>
                ) : null}
                {item.command ? (
                  <Text
                    selectable
                    style={[
                      styles.code,
                      { backgroundColor: colors.surface, color: colors.text },
                    ]}
                  >
                    $ {item.command}
                  </Text>
                ) : null}
                {item.diff || item.output ? (
                  <Text
                    selectable
                    style={[
                      styles.code,
                      { backgroundColor: colors.surface, color: colors.text },
                    ]}
                  >
                    {item.diff ?? item.output}
                  </Text>
                ) : null}
                {item.text || item.summary ? (
                  <Text
                    selectable
                    style={[typography.body, { color: colors.text }]}
                  >
                    {item.text ?? item.summary}
                  </Text>
                ) : null}
              </View>
            ))}
            {turn.usage ? (
              <Text
                style={[typography.footnote, { color: colors.textTertiary }]}
              >
                {formatTokens(turn.usage.totalTokens)} {copy.tokensLabel}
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

      <ComposerNative model={model} copy={copy} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.sm },
  sectionGap: { gap: spacing.sm },
  smallGap: { gap: spacing.xs },
  card: {
    borderWidth: 1,
    borderRadius: 10,
    padding: spacing.md,
    gap: spacing.xs,
  },
  code: {
    fontFamily: "monospace",
    fontSize: 12,
    padding: spacing.sm,
    borderRadius: 6,
  },
});
