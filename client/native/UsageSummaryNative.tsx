import { useState } from "react";
import {
  Button,
  Pressable,
  ProgressBar,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import type { CodexRateWindow } from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  formatCreditsNotice,
  formatPercent,
  formatPlanLabel,
  formatRateWindowLabel,
  formatResetPhrase,
  formatShortDate,
  formatTokens,
  type CodexLabels,
} from "../shared/translations";
import { SignInNative } from "./SignInNative";

interface UsageSummaryNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
  defaultExpanded?: boolean;
}

function QuotaMeterNative({
  label,
  window,
  copy,
}: {
  label: string;
  window: CodexRateWindow;
  copy: CodexLabels;
}) {
  const { colors } = useThemeColors();
  const clamped = Math.min(100, Math.max(0, window.usedPercent));
  return (
    <View style={styles.meter}>
      <View style={styles.between}>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {label}
        </Text>
        <Text style={[typography.captionMedium, { color: colors.text }]}>
          {formatPercent(clamped)} {copy.usedSuffix}
        </Text>
      </View>
      <ProgressBar
        value={clamped}
        tone={clamped >= 75 ? "accent" : "neutral"}
        thickness="hairline"
        accessibilityLabel={label}
      />
      <Text style={[typography.footnote, { color: colors.textTertiary }]}>
        {formatResetPhrase(copy, window.resetsAt, window.resetAfterSeconds)}
      </Text>
    </View>
  );
}

export function UsageSummaryNative({
  model,
  copy,
  defaultExpanded = false,
}: UsageSummaryNativeProps) {
  const { colors } = useThemeColors();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const account = model.accountStatus;
  const runtime = model.overview.value?.overview.runtime;

  if (model.accountResource.status === "loading" && !account) {
    return (
      <View
        style={[
          styles.strip,
          { backgroundColor: colors.surfaceRaised, borderColor: colors.separator },
        ]}
      >
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {copy.loadingUsage}
        </Text>
      </View>
    );
  }

  if (!account) return null;

  const isSignedOut = account.authMode === "none";
  const primary = account.rateLimits?.primary;
  const secondary = account.rateLimits?.secondary;
  const usableCredits = (account.resetCredits?.credits ?? []).filter(
    (credit) => credit.status.toLowerCase() === "available",
  );
  const creditsNotice = formatCreditsNotice(copy, account);
  const isDetailOpen = expanded || Boolean(model.loginState);
  const dailyBuckets = account.profileUsage?.dailyBuckets?.slice(-14) ?? [];
  const peakBucket = dailyBuckets.reduce(
    (highest, bucket) => Math.max(highest, bucket.tokens),
    0,
  );
  const denom = Math.max(peakBucket, 1);
  const totalTokens =
    account.profileUsage?.lifetimeTokens ?? account.localStats.totalTokens;

  const metaLine = [
    account.email,
    account.subscriptionActiveUntil
      ? `${copy.activeUntil} ${formatShortDate(account.subscriptionActiveUntil)}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      style={[
        styles.strip,
        { backgroundColor: colors.surfaceRaised, borderColor: colors.separator },
      ]}
    >
      {account.codexHeld ? (
        <Text
          accessibilityRole="alert"
          style={[typography.captionMedium, { color: colors.error }]}
        >
          {account.holdReason || copy.heldBanner}
        </Text>
      ) : null}

      <View style={styles.between}>
        <View style={styles.planBlock}>
          <View style={styles.planRow}>
            <View
              style={[
                styles.dot,
                { backgroundColor: isSignedOut ? colors.warning : colors.success },
              ]}
            />
            <Text style={[typography.bodySemibold, { color: colors.text }]}>
              {formatPlanLabel(copy, account)}
            </Text>
          </View>
          {metaLine ? (
            <Text
              numberOfLines={1}
              style={[typography.footnote, { color: colors.textTertiary }]}
            >
              {metaLine}
            </Text>
          ) : null}
        </View>

        {!isSignedOut ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setExpanded((current) => !current)}
            style={styles.toggleBtn}
          >
            <Text
              style={[typography.caption, { color: colors.textSecondary }]}
            >
              {isDetailOpen ? `${copy.hideTrends} ▴` : `${copy.usageTrends} ▾`}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {isSignedOut ? (
        <SignInNative model={model} copy={copy} />
      ) : primary || secondary ? (
        <View style={styles.metersCol}>
          {primary ? (
            <QuotaMeterNative
              label={formatRateWindowLabel(
                copy,
                primary.windowMinutes,
                copy.windowPrimary,
              )}
              window={primary}
              copy={copy}
            />
          ) : null}
          {secondary ? (
            <QuotaMeterNative
              label={formatRateWindowLabel(
                copy,
                secondary.windowMinutes,
                copy.windowSecondary,
              )}
              window={secondary}
              copy={copy}
            />
          ) : null}
        </View>
      ) : null}

      {!isSignedOut && creditsNotice ? (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {copy.creditsSection}: {creditsNotice}
        </Text>
      ) : null}

      {!isSignedOut
        ? usableCredits.map((credit) => (
            <View key={credit.id} style={styles.between}>
              <Text style={[typography.caption, { color: colors.text }]}>
                {copy.resetCreditsSection} · {credit.resetType}
              </Text>
              <Button
                size="sm"
                variant="secondary"
                fullWidth={false}
                loading={model.consumingCreditId === credit.id}
                disabled={Boolean(model.consumingCreditId)}
                onPress={() => void model.consumeResetCredit(credit.id)}
              >
                {copy.consumeCredit}
              </Button>
            </View>
          ))
        : null}

      {!isSignedOut && isDetailOpen ? (
        <View
          style={[styles.extraSection, { borderTopColor: colors.separator }]}
        >
          <View style={styles.smallGap}>
            <Text
              style={[typography.captionMedium, { color: colors.textSecondary }]}
            >
              {copy.recent14Days}
            </Text>
            <Text
              style={[typography.footnote, { color: colors.textTertiary }]}
            >
              {account.localStats.totalThreads} {copy.localThreads} ·{" "}
              {formatTokens(totalTokens)} {copy.tokensLabel}
              {account.profileUsage?.peakDailyTokens !== undefined
                ? ` · ${copy.peakDaily} ${formatTokens(account.profileUsage.peakDailyTokens)}`
                : ""}
            </Text>
          </View>

          {dailyBuckets.length > 0 ? (
            <View style={styles.barsRow}>
              {dailyBuckets.map((bucket) => (
                <View
                  key={bucket.startDate}
                  style={[
                    styles.barItem,
                    {
                      height:
                        bucket.tokens <= 0
                          ? 3
                          : Math.max(
                              4,
                              Math.round((bucket.tokens / denom) * 28),
                            ),
                      backgroundColor:
                        peakBucket > 0 && bucket.tokens === peakBucket
                          ? colors.text
                          : colors.separatorStrong,
                    },
                  ]}
                />
              ))}
            </View>
          ) : null}

          <SignInNative model={model} copy={copy} />

          {runtime?.version ? (
            <Text style={[typography.footnote, { color: colors.textTertiary }]}>
              Codex CLI v{runtime.version}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.sm,
  },
  between: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  planBlock: { flex: 1, gap: 2 },
  planRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  toggleBtn: { paddingVertical: 4, paddingHorizontal: 6 },
  metersCol: { gap: spacing.sm },
  meter: { gap: 4 },
  extraSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  smallGap: { gap: 2 },
  barsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 4,
    height: 30,
  },
  barItem: { flex: 1, borderRadius: 2 },
});
