import { useState } from "react";
import {
  Button,
  CapsuleContentViewport,
  SegmentedControl,
  Select,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
  useTranslation,
} from "@liyanlabs/plugin-ui";
import { useCodexWorkspace } from "../shared/hooks";
import type {
  CapsuleExtensionProps,
  CodexClientContext,
} from "../shared/hostTypes";
import { homeKindLabel, labels } from "../shared/translations";
import { ConversationNative } from "./ConversationNative";
import { ThreadListNative } from "./ThreadListNative";
import { UsageAccountNative } from "./UsageAccountNative";

type NativeTab = "threads" | "chat" | "usage";

export interface CodexNativeViewProps extends CapsuleExtensionProps {
  context: CodexClientContext;
}

export function CodexWorkspaceView({
  context,
  address,
  visible,
  onAddressChange,
}: CodexNativeViewProps) {
  const { colors } = useThemeColors();
  const { i18n } = useTranslation();
  const copy = labels(i18n.resolvedLanguage);
  const model = useCodexWorkspace(context, {
    address,
    visible,
    onAddressChange,
  });
  const [tab, setTab] = useState<NativeTab>("threads");

  const openThread = (threadId: string) => {
    model.selectThread(threadId);
    setTab("chat");
  };

  const startNewThread = () => {
    model.selectThread(null);
    setTab("chat");
  };

  return (
    <View
      style={[styles.root, { backgroundColor: colors.surface }]}
      testID="codex-native-workspace"
    >
      <View
        style={[styles.header, { borderBottomColor: colors.separator }]}
      >
        <View style={styles.headerRow}>
          <Text style={[typography.bodySemibold, { color: colors.text }]}>
            {copy.title}
          </Text>
          <Button
            size="sm"
            variant="ghost"
            fullWidth={false}
            loading={model.isRefreshing}
            onPress={model.refreshAll}
          >
            {copy.refresh}
          </Button>
        </View>

        {model.homes.length > 0 ? (
          <Select
            label={copy.home}
            value={model.activeHomeId}
            options={model.homes.map((home) => ({
              value: home.homeId,
              label: `${home.label} · ${homeKindLabel(copy, home.kind)}`,
            }))}
            onChange={model.selectHome}
          />
        ) : null}

        {model.overviewError ? (
          <Text
            accessibilityRole="alert"
            style={[typography.caption, { color: colors.error }]}
          >
            {model.overviewError || copy.overviewFailed}
          </Text>
        ) : null}
        {model.actionError ? (
          <Text
            accessibilityRole="alert"
            style={[typography.caption, { color: colors.error }]}
          >
            {model.actionError}
          </Text>
        ) : null}

        <SegmentedControl
          segments={[
            { value: "threads", label: copy.tabsThreads },
            { value: "chat", label: copy.tabsChat },
            { value: "usage", label: copy.tabsUsage },
          ]}
          value={tab}
          onChange={setTab}
          accessibilityLabel={copy.title}
        />
      </View>

      <CapsuleContentViewport
        enabled={visible !== false}
        backgroundColor={colors.surface}
      >
        {tab === "threads" ? (
          <ThreadListNative
            model={model}
            copy={copy}
            onOpenThread={openThread}
            onStartNewThread={startNewThread}
          />
        ) : tab === "chat" ? (
          <ConversationNative model={model} copy={copy} />
        ) : (
          <UsageAccountNative model={model} copy={copy} />
        )}
      </CapsuleContentViewport>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    padding: spacing.md,
    gap: spacing.sm,
    borderBottomWidth: 1,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});
