import React, { useMemo, useRef, useState } from "react";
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
import {
  extractToolArgumentPreview,
  formatStructuredDetail,
  groupTurnItems,
  singleLinePreview,
  formatTraceGroupSummary,
} from "../shared/traceGroup";
import type { CodexLabels } from "../shared/translations";
import { ApprovalCardNative } from "./ApprovalCardNative";
import { ComposerNative } from "./ComposerNative";
import { MarkdownNative } from "./MarkdownNative";

interface ConversationNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

const TurnItemNative = React.memo(function TurnItemNative({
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
        <MarkdownNative text={item.text ?? ""} />
      </View>
    );
  }

  if (item.type === "agent_message") {
    return <MarkdownNative text={item.text ?? ""} />;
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
          style={[typography.caption, styles.errorTitle, { color: colors.error }]}
        >
          {copy.errorTitle}
        </Text>
        <MarkdownNative
          text={item.text ?? ""}
          compact
          textColor={colors.error}
        />
      </View>
    );
  }

  const isProseTrace = item.type === "reasoning" || item.type === "plan";
  const isMonoPreview =
    item.type === "command" || item.type === "file_change";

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

  const toolArgPreview =
    item.type === "tool_call"
      ? extractToolArgumentPreview(item.arguments)
      : "";

  const previewText =
    item.type === "command"
      ? singleLinePreview(item.command, 96)
      : item.type === "file_change"
        ? item.path ?? ""
        : item.type === "tool_call"
          ? toolArgPreview
            ? `${item.toolName ?? ""} · ${toolArgPreview}`.replace(/^ · /, "")
            : item.toolName ?? ""
          : singleLinePreview(item.summary ?? item.text, 96);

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
            formatStructuredDetail(item.arguments),
            formatStructuredDetail(item.result),
          ]
            .filter(Boolean)
            .join("\n\n") ||
          item.text ||
          item.summary ||
          ""
        : item.diff ??
          item.output ??
          item.summary ??
          item.text ??
          "";

  const expandable = Boolean(detailBody);

  const headerRow = (
    <View style={styles.traceTrigger}>
      {expandable ? (
        <Text style={[typography.caption, { color: colors.textTertiary }]}>
          {expanded ? "▾" : "▸"}
        </Text>
      ) : null}
      <Text style={[typography.caption, { color: colors.textSecondary }]}>
        {kindLabel}
      </Text>
      {previewText ? (
        <Text
          numberOfLines={1}
          style={[
            typography.footnote,
            isMonoPreview ? styles.tracePreviewMono : styles.tracePreviewProse,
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
    </View>
  );

  return (
    <View style={styles.smallGap}>
      {expandable ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded((current) => !current)}
        >
          {headerRow}
        </Pressable>
      ) : (
        headerRow
      )}

      {expanded && detailBody ? (
        isProseTrace ? (
          <View
            style={[
              styles.proseBox,
              {
                backgroundColor: colors.surfaceRaised,
                borderColor: colors.separator,
              },
            ]}
          >
            <MarkdownNative
              text={detailBody}
              compact
              textColor={colors.textSecondary}
            />
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[
              styles.codeScroll,
              {
                backgroundColor: colors.surfaceRaised,
                borderColor: colors.separator,
              },
            ]}
          >
            <Text
              selectable
              style={[styles.codeText, { color: colors.textSecondary }]}
            >
              {detailBody}
            </Text>
          </ScrollView>
        )
      ) : null}
    </View>
  );
});

const TraceGroupNative = React.memo(function TraceGroupNative({
  items,
  copy,
}: {
  items: readonly CodexThreadItem[];
  copy: CodexLabels;
}) {
  const { colors } = useThemeColors();
  const [expanded, setExpanded] = useState(false);

  const summary = useMemo(
    () => formatTraceGroupSummary(items, copy),
    [items, copy],
  );

  return (
    <View
      style={[
        styles.traceGroup,
        {
          backgroundColor: colors.surfaceRaised,
          borderColor: colors.separator,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => setExpanded((current) => !current)}
        style={styles.traceGroupHeader}
      >
        <Text style={[typography.caption, { color: colors.textTertiary }]}>
          {expanded ? "▾" : "▸"}
        </Text>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {items.length} {copy.stepsGroupLabel}
        </Text>
        {summary ? (
          <Text
            numberOfLines={1}
            style={[
              typography.footnote,
              styles.tracePreviewProse,
              { color: colors.textTertiary },
            ]}
          >
            {summary}
          </Text>
        ) : null}
      </Pressable>
      {expanded ? (
        <View
          style={[
            styles.traceGroupBody,
            { borderTopColor: colors.separator },
          ]}
        >
          {items.map((item) => (
            <TurnItemNative key={item.id} item={item} copy={copy} />
          ))}
        </View>
      ) : null}
    </View>
  );
});

export function ConversationNative({ model, copy }: ConversationNativeProps) {
  const { colors } = useThemeColors();
  const threadRead = model.conversation.threadRead;
  const scrollRef = useRef<import("@liyanlabs/plugin-ui").ScrollViewHandle | null>(null);
  const scrolledThreadRef = useRef<string | null>(null);
  const threadId = threadRead?.thread.id ?? null;
  const turns = threadRead?.turns ?? [];
  const earliestIndex = turns[0]?.index ?? 0;
  const loadEarlierLabel =
    earliestIndex > 0
      ? `${copy.loadEarlier} (${earliestIndex} ${copy.earlierTurnsSuffix})`
      : copy.loadEarlier;

  return (
    <View style={styles.fill}>
      <ScrollView
        ref={scrollRef}
        style={styles.fill}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onContentSizeChange={() => {
          if (threadId && scrolledThreadRef.current !== threadId && turns.length > 0) {
            scrolledThreadRef.current = threadId;
            scrollRef.current?.scrollToEnd?.({ animated: false });
          }
        }}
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
            {loadEarlierLabel}
          </Button>
        ) : null}

        {threadRead && !model.conversation.loading && turns.length === 0 ? (
          <Text
            style={[
              typography.caption,
              styles.emptyText,
              { color: colors.textSecondary },
            ]}
          >
            {copy.emptyThreadHistory}
          </Text>
        ) : null}

        {turns.map((turn) => {
          const segments = groupTurnItems(turn.items);
          return (
            <View key={turn.id} style={styles.sectionGap}>
              {segments.map((segment) =>
                segment.kind === "trace_group" ? (
                  <TraceGroupNative
                    key={segment.id}
                    items={segment.items}
                    copy={copy}
                  />
                ) : (
                  <TurnItemNative
                    key={segment.item.id}
                    item={segment.item}
                    copy={copy}
                  />
                ),
              )}
              {turn.status === "running" ? (
                <Text
                  style={[typography.footnote, { color: colors.textTertiary }]}
                >
                  {copy.statusRunning}…
                </Text>
              ) : null}
            </View>
          );
        })}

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
  emptyText: {
    textAlign: "center",
    paddingVertical: spacing.lg,
  },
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
    gap: 4,
  },
  errorTitle: {
    fontWeight: "700",
  },
  traceTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  tracePreviewMono: {
    flex: 1,
    fontFamily: "monospace",
  },
  tracePreviewProse: {
    flex: 1,
  },
  proseBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: spacing.sm,
    marginLeft: spacing.md,
  },
  codeScroll: {
    borderRadius: 8,
    borderWidth: 1,
    marginLeft: spacing.md,
  },
  codeText: {
    fontFamily: "monospace",
    fontSize: 12,
    lineHeight: 18,
    padding: spacing.sm,
  },
  traceGroup: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: "hidden",
  },
  traceGroupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  traceGroupBody: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
});
