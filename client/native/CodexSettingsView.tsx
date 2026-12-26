import { useState } from "react";
import {
  Button,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
  useTranslation,
} from "@liyanlabs/plugin-ui";
import type { OverviewSnapshot } from "../shared/contract";
import type { CodexClientContext } from "../shared/hostTypes";
import { overviewResourceAddress } from "../shared/resources";
import {
  authModeLabel,
  homeKindLabel,
  labels,
} from "../shared/translations";
import { useStickyResource } from "../shared/useCodexResources";

export interface CodexSettingsNativeProps {
  context: CodexClientContext;
}

export function CodexSettingsView({ context }: CodexSettingsNativeProps) {
  const { colors } = useThemeColors();
  const { i18n } = useTranslation();
  const copy = labels(i18n.resolvedLanguage);
  const [refreshTick, setRefreshTick] = useState(0);

  const overview = useStickyResource<OverviewSnapshot>(
    context,
    overviewResourceAddress(refreshTick),
    "codex:settings",
  );

  const runtime = overview.value?.overview.runtime;
  const homes = overview.value?.overview.homes ?? [];
  const defaultHomeId = overview.value?.overview.defaultHomeId ?? "";
  const failureMessage =
    overview.status === "failed" && overview.failure
      ? overview.failure instanceof Error
        ? overview.failure.message
        : String(overview.failure)
      : null;

  return (
    <View style={styles.root} testID="codex-native-settings">
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={[typography.bodySemibold, { color: colors.text }]}>
            {copy.settingsTitle}
          </Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {copy.settingsSubtitle}
          </Text>
        </View>
        <Button
          size="sm"
          variant="ghost"
          fullWidth={false}
          loading={overview.status === "loading"}
          onPress={() => setRefreshTick((tick) => tick + 1)}
        >
          {copy.refresh}
        </Button>
      </View>

      {failureMessage ? (
        <Text
          accessibilityRole="alert"
          style={[typography.caption, { color: colors.error }]}
        >
          {failureMessage || copy.overviewFailed}
        </Text>
      ) : null}

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surfaceRaised, borderColor: colors.separator },
        ]}
      >
        <Text style={[typography.captionMedium, { color: colors.text }]}>
          {copy.settingsRuntimeSection}
        </Text>
        {!runtime && overview.status === "loading" ? (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {copy.settingsChecking}
          </Text>
        ) : runtime ? (
          <>
            <Text
              style={[
                typography.caption,
                { color: runtime.available ? colors.success : colors.error },
              ]}
            >
              {runtime.available
                ? copy.settingsRuntimeReady
                : copy.settingsRuntimeUnavailable}
              {runtime.version ? ` · v${runtime.version}` : ""}
              {" · "}
              {runtime.appServerSupported
                ? copy.settingsAppServerReady
                : copy.settingsAppServerMissing}
            </Text>
            {!runtime.available ? (
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                {runtime.error || copy.settingsInstallHint}
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {copy.settingsInstallHint}
          </Text>
        )}
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surfaceRaised, borderColor: colors.separator },
        ]}
      >
        <Text style={[typography.captionMedium, { color: colors.text }]}>
          {copy.settingsHomesSection} ({homes.length})
        </Text>
        {homes.length === 0 ? (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {copy.settingsHomesEmpty}
          </Text>
        ) : (
          homes.map((home) => (
            <View
              key={home.homeId}
              style={[styles.homeItem, { borderTopColor: colors.separator }]}
            >
              <Text style={[typography.captionMedium, { color: colors.text }]}>
                {home.label} · {homeKindLabel(copy, home.kind)}
                {home.homeId === defaultHomeId
                  ? ` · ${copy.settingsDefaultBadge}`
                  : ""}
              </Text>
              <Text style={[typography.footnote, { color: colors.textSecondary }]}>
                {authModeLabel(copy, home.authMode)}
                {home.planType ? ` · ${home.planType}` : ""}
                {home.email ? ` · ${home.email}` : ""}
                {home.defaultModel ? ` · ${home.defaultModel}` : ""}
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    padding: spacing.md,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  card: {
    borderWidth: 1,
    borderRadius: 8,
    padding: spacing.md,
    gap: spacing.xs,
  },
  homeItem: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.xs,
    gap: 2,
  },
});
