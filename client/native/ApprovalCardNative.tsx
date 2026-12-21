import { useState } from "react";
import {
  Button,
  Input,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import type { CodexPendingApproval } from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import type { CodexLabels } from "../shared/translations";

interface ApprovalCardNativeProps {
  approval: CodexPendingApproval;
  copy: CodexLabels;
  busy: boolean;
  onRespond: CodexWorkspaceModel["conversation"]["respondApproval"];
}

export function ApprovalCardNative({
  approval,
  copy,
  busy,
  onRespond,
}: ApprovalCardNativeProps) {
  const { colors } = useThemeColors();
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const respond = (decision: string) => {
    void onRespond({
      threadId: approval.threadId,
      approvalId: approval.approvalId,
      decision,
      answers: approval.kind === "user_input" ? answers : undefined,
    });
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surfaceRaised, borderColor: colors.warning },
      ]}
    >
      <Text style={[typography.bodySemibold, { color: colors.text }]}>
        {approval.title || copy.approvalRequired}
      </Text>
      {approval.summary ? (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {approval.summary}
        </Text>
      ) : null}
      {approval.command ? (
        <Text
          selectable
          style={[
            styles.code,
            { backgroundColor: colors.surface, color: colors.text },
          ]}
        >
          $ {approval.command}
        </Text>
      ) : null}
      {approval.diff ? (
        <Text
          selectable
          style={[
            styles.code,
            { backgroundColor: colors.surface, color: colors.text },
          ]}
        >
          {approval.diff}
        </Text>
      ) : null}
      {approval.kind === "user_input" &&
      approval.questions &&
      approval.questions.length > 0 ? (
        <View style={styles.sectionGap}>
          {approval.questions.map((question) => (
            <View key={question.id} style={styles.smallGap}>
              <Text style={[typography.captionMedium, { color: colors.text }]}>
                {question.question}
              </Text>
              {question.options && question.options.length > 0 ? (
                <View style={styles.rowWrap}>
                  {question.options.map((option) => (
                    <Button
                      key={option.label}
                      size="sm"
                      fullWidth={false}
                      variant={
                        answers[question.id] === option.label
                          ? "primary"
                          : "secondary"
                      }
                      onPress={() =>
                        setAnswers((current) => ({
                          ...current,
                          [question.id]: option.label,
                        }))
                      }
                    >
                      {option.label}
                    </Button>
                  ))}
                </View>
              ) : null}
              <Input
                value={answers[question.id] ?? ""}
                onChangeText={(text) =>
                  setAnswers((current) => ({
                    ...current,
                    [question.id]: text,
                  }))
                }
                placeholder={copy.answerPlaceholder}
                size="sm"
              />
            </View>
          ))}
          <View style={styles.rowWrap}>
            <Button
              size="sm"
              fullWidth={false}
              loading={busy}
              onPress={() => respond("accept")}
            >
              {copy.submitAnswers}
            </Button>
            <Button
              size="sm"
              variant="danger"
              fullWidth={false}
              disabled={busy}
              onPress={() => respond("decline")}
            >
              {copy.decline}
            </Button>
          </View>
        </View>
      ) : (
        <View style={styles.rowWrap}>
          <Button
            size="sm"
            fullWidth={false}
            loading={busy}
            onPress={() => respond("accept")}
          >
            {copy.accept}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            fullWidth={false}
            disabled={busy}
            onPress={() => respond("accept_for_session")}
          >
            {copy.acceptForSession}
          </Button>
          <Button
            size="sm"
            variant="danger"
            fullWidth={false}
            disabled={busy}
            onPress={() => respond("decline")}
          >
            {copy.decline}
          </Button>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
