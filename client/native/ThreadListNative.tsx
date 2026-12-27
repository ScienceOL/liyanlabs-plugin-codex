import { useState } from "react";
import {
  Button,
  Input,
  Pressable,
  ScrollView,
  SegmentedControl,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import type { CodexThreadSummary } from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  folderBaseName,
  formatRelativeTime,
  threadStatusLabel,
  type CodexLabels,
} from "../shared/translations";
import { ComposerNative } from "./ComposerNative";
import { UsageSummaryNative } from "./UsageSummaryNative";

interface ThreadListNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
  onOpenThread: (threadId: string) => void;
}

export function ThreadListNative({
  model,
  copy,
  onOpenThread,
}: ThreadListNativeProps) {
  const { colors } = useThemeColors();
  const [actionsThreadId, setActionsThreadId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const beginRename = (thread: CodexThreadSummary) => {
    setActionsThreadId(null);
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
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <UsageSummaryNative model={model} copy={copy} />

      <ComposerNative model={model} copy={copy} mode="hub" />

      <View style={styles.toolbarGap}>
        <SegmentedControl
          segments={[
            { value: "active", label: copy.recentThreads },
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

        <Input
          value={model.threadQuery.search}
          onChangeText={(text) =>
            model.setThreadQuery((current) => ({ ...current, search: text }))
          }
          placeholder={copy.searchPlaceholder}
          accessibilityLabel={copy.searchPlaceholder}
          size="sm"
        />
      </View>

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

      <View style={[styles.rows, { borderTopColor: colors.separator }]}>
        {model.threadsList.threads.map((thread) => {
          const busy = model.managingThreadId === thread.id;
          const expandedActions = actionsThreadId === thread.id;
          const relTime = formatRelativeTime(copy, thread.updatedAt);
          const metaText = [
            thread.cwd ? folderBaseName(thread.cwd) : null,
            relTime,
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <View
              key={thread.id}
              style={[styles.row, { borderBottomColor: colors.separator }]}
            >
              {renamingId === thread.id ? (
                <View style={styles.renameBox}>
                  <Input
                    value={renameDraft}
                    onChangeText={setRenameDraft}
                    placeholder={copy.renamePlaceholder}
                    size="sm"
                  />
                  <View style={styles.actionRow}>
                    <Button
                      size="sm"
                      fullWidth={false}
                      disabled={busy}
                      onPress={() => void commitRename(thread.id)}
                    >
                      {copy.save}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      fullWidth={false}
                      onPress={() => setRenamingId(null)}
                    >
                      {copy.cancel}
                    </Button>
                  </View>
                </View>
              ) : (
                <View style={styles.rowMain}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onOpenThread(thread.id)}
                    style={styles.rowBody}
                  >
                    <View style={styles.titleRow}>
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
                          ● {threadStatusLabel(copy, thread.status)}
                        </Text>
                      ) : null}
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.bodyMedium,
                          styles.rowTitle,
                          { color: colors.text },
                        ]}
                      >
                        {thread.title || copy.untitledThread}
                      </Text>
                    </View>
                    {thread.preview ? (
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.caption,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {thread.preview}
                      </Text>
                    ) : null}
                    {metaText ? (
                      <Text
                        style={[
                          typography.footnote,
                          { color: colors.textTertiary },
                        ]}
                      >
                        {metaText}
                      </Text>
                    ) : null}
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={copy.moreActions}
                    onPress={() =>
                      setActionsThreadId((current) =>
                        current === thread.id ? null : thread.id,
                      )
                    }
                    style={styles.moreBtn}
                  >
                    <Text
                      style={[typography.body, { color: colors.textTertiary }]}
                    >
                      ···
                    </Text>
                  </Pressable>
                </View>
              )}

              {expandedActions && renamingId !== thread.id ? (
                <View style={styles.actionRow}>
                  <Button
                    size="sm"
                    variant="ghost"
                    fullWidth={false}
                    disabled={busy}
                    onPress={() => beginRename(thread)}
                  >
                    {copy.rename}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    fullWidth={false}
                    disabled={busy}
                    onPress={() => {
                      setActionsThreadId(null);
                      void model.manageThread(thread.id, "fork");
                    }}
                  >
                    {copy.fork}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    fullWidth={false}
                    disabled={busy}
                    onPress={() => {
                      setActionsThreadId(null);
                      void model.manageThread(
                        thread.id,
                        thread.archived ? "unarchive" : "archive",
                      );
                    }}
                  >
                    {thread.archived ? copy.unarchive : copy.archive}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    fullWidth={false}
                    disabled={busy}
                    onPress={() => {
                      setActionsThreadId(null);
                      void model.deleteThread(thread.id);
                    }}
                  >
                    {copy.deleteAction}
                  </Button>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {model.threadsList.nextCursor ? (
        <Button
          size="sm"
          variant="ghost"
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
  content: { padding: spacing.md, gap: spacing.md },
  toolbarGap: { gap: spacing.sm },
  rows: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  rowMain: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  rowBody: { flex: 1, gap: 3 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTitle: { flex: 1 },
  moreBtn: { paddingHorizontal: 8, paddingVertical: 2 },
  renameBox: { gap: spacing.xs },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});
