import {
  Button,
  Input,
  Pressable,
  ScrollView,
  SegmentedControl,
  Select,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  formatTokens,
  shortWorkspacePath,
  threadStatusLabel,
  type CodexLabels,
} from "../shared/translations";

interface ThreadListNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
  onOpenThread: (threadId: string) => void;
  onStartNewThread: () => void;
}

const allWorkspacesValue = "__all__";

export function ThreadListNative({
  model,
  copy,
  onOpenThread,
  onStartNewThread,
}: ThreadListNativeProps) {
  const { colors } = useThemeColors();

  const workspaceOptions = [
    { value: allWorkspacesValue, label: copy.allWorkspaces },
    ...model.threadsList.workspaces.map((cwd) => ({
      value: cwd,
      label: shortWorkspacePath(cwd),
    })),
  ];

  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Button
        variant="primary"
        size="sm"
        disabled={!model.available}
        onPress={onStartNewThread}
      >
        {copy.newThread}
      </Button>

      <Input
        value={model.threadQuery.search}
        onChangeText={(text) =>
          model.setThreadQuery((current) => ({ ...current, search: text }))
        }
        placeholder={copy.searchPlaceholder}
        accessibilityLabel={copy.searchPlaceholder}
        size="sm"
      />

      <SegmentedControl
        segments={[
          { value: "active", label: copy.activeThreads },
          { value: "archived", label: copy.archivedThreads },
        ]}
        value={model.threadQuery.archived ? "archived" : "active"}
        onChange={(value) =>
          model.setThreadQuery((current) => ({
            ...current,
            archived: value === "archived",
          }))
        }
      />

      {model.threadsList.workspaces.length > 0 ? (
        <Select
          label={copy.workspaceDir}
          value={model.threadQuery.cwd || allWorkspacesValue}
          options={workspaceOptions}
          onChange={(value) =>
            model.setThreadQuery((current) => ({
              ...current,
              cwd: value === allWorkspacesValue ? "" : value,
            }))
          }
        />
      ) : null}

      {model.threadsList.error ? (
        <Text
          accessibilityRole="alert"
          style={[typography.caption, { color: colors.error }]}
        >
          {model.threadsList.error}
        </Text>
      ) : null}

      {model.threadsList.loading && model.threadsList.threads.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {copy.loadingThreads}
        </Text>
      ) : null}

      {!model.threadsList.loading && model.threadsList.threads.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {copy.noThreads}
        </Text>
      ) : null}

      {model.threadsList.threads.map((thread) => {
        const selected = model.selectedThreadId === thread.id;
        const busy = model.managingThreadId === thread.id;
        return (
          <View
            key={thread.id}
            style={[
              styles.card,
              {
                backgroundColor: selected
                  ? colors.accentContainer
                  : colors.surfaceRaised,
                borderColor: selected ? colors.accent : colors.separator,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpenThread(thread.id)}
              style={styles.cardBody}
            >
              <Text
                numberOfLines={1}
                style={[typography.bodySemibold, { color: colors.text }]}
              >
                {thread.title || copy.untitledThread}
              </Text>
              {thread.preview ? (
                <Text
                  numberOfLines={2}
                  style={[typography.caption, { color: colors.textSecondary }]}
                >
                  {thread.preview}
                </Text>
              ) : null}
              <View style={styles.metaRow}>
                {thread.status !== "idle" ? (
                  <Text
                    style={[
                      typography.footnote,
                      {
                        color:
                          thread.status === "error"
                            ? colors.error
                            : colors.accent,
                      },
                    ]}
                  >
                    {threadStatusLabel(copy, thread.status)}
                  </Text>
                ) : null}
                {thread.cwd ? (
                  <Text
                    style={[typography.footnote, { color: colors.textTertiary }]}
                  >
                    {shortWorkspacePath(thread.cwd)}
                  </Text>
                ) : null}
                {thread.model ? (
                  <Text
                    style={[typography.footnote, { color: colors.textTertiary }]}
                  >
                    {thread.model}
                  </Text>
                ) : null}
                {thread.tokensUsed > 0 ? (
                  <Text
                    style={[typography.footnote, { color: colors.textTertiary }]}
                  >
                    {formatTokens(thread.tokensUsed)} {copy.tokensLabel}
                  </Text>
                ) : null}
              </View>
            </Pressable>
            <View style={styles.actionRow}>
              <Button
                size="sm"
                variant="ghost"
                fullWidth={false}
                disabled={busy}
                onPress={() =>
                  void model.manageThread(
                    thread.id,
                    thread.archived ? "unarchive" : "archive",
                  )
                }
              >
                {thread.archived ? copy.unarchive : copy.archive}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                fullWidth={false}
                disabled={busy}
                onPress={() => void model.manageThread(thread.id, "fork")}
              >
                {copy.fork}
              </Button>
              <Button
                size="sm"
                variant="danger"
                fullWidth={false}
                disabled={busy}
                onPress={() => void model.deleteThread(thread.id)}
              >
                {copy.deleteAction}
              </Button>
            </View>
          </View>
        );
      })}

      {model.threadsList.nextCursor ? (
        <Button
          size="sm"
          variant="secondary"
          loading={model.threadsList.loadingMore}
          onPress={() => void model.threadsList.loadMore()}
        >
          {copy.loadMore}
        </Button>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.sm },
  card: {
    borderWidth: 1,
    borderRadius: 10,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardBody: { gap: spacing.xs },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});
