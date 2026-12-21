import {
  Button,
  ProgressBar,
  ScrollView,
  StyleSheet,
  Text,
  View,
  spacing,
  typography,
  useThemeColors,
} from "@liyanlabs/plugin-ui";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  authModeLabel,
  formatCountdown,
  formatPercent,
  formatRateWindowLabel,
  formatShortDate,
  formatTokens,
  type CodexLabels,
} from "../shared/translations";
import { SignInNative } from "./SignInNative";

interface UsageAccountNativeProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

export function UsageAccountNative({ model, copy }: UsageAccountNativeProps) {
  const { colors } = useThemeColors();
  const account = model.accountStatus;
  const hasCreditsOrSpendDetails = Boolean(
    account?.credits?.balance ||
      account?.spendControl?.usedPercent !== undefined,
  );
  const dailyBuckets = account?.profileUsage?.dailyBuckets?.slice(-10) ?? [];
  const peakBucket = dailyBuckets.reduce(
    (highest, bucket) => Math.max(highest, bucket.tokens),
    1,
  );

  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {account?.codexHeld ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surfaceRaised, borderColor: colors.error },
          ]}
        >
          <Text
            accessibilityRole="alert"
            style={[typography.captionMedium, { color: colors.error }]}
          >
            {account.holdReason || copy.heldBanner}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surfaceRaised, borderColor: colors.separator },
        ]}
      >
        <Text style={[typography.bodySemibold, { color: colors.text }]}>
          {copy.accountSection}
        </Text>
        {account ? (
          <>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {authModeLabel(copy, account.authMode)}
              {account.email ? ` · ${account.email}` : ""}
            </Text>
            {account.planType ? (
              <Text style={[typography.caption, { color: colors.text }]}>
                {copy.planLabel}: {account.planType}
                {account.workspaceName ? ` · ${account.workspaceName}` : ""}
              </Text>
            ) : null}
            {account.subscriptionActiveUntil ? (
              <Text
                style={[typography.footnote, { color: colors.textTertiary }]}
              >
                {copy.activeUntil}:{" "}
                {formatShortDate(account.subscriptionActiveUntil)}
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {copy.loadingUsage}
          </Text>
        )}
      </View>

      {account?.rateLimits &&
      (account.rateLimits.primary || account.rateLimits.secondary) ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.separator,
            },
          ]}
        >
          <Text style={[typography.bodySemibold, { color: colors.text }]}>
            {copy.rateLimitsSection}
          </Text>
          {account.rateLimits.primary ? (
            <View style={styles.smallGap}>
              <View style={styles.between}>
                <Text style={[typography.caption, { color: colors.text }]}>
                  {formatRateWindowLabel(
                    copy,
                    account.rateLimits.primary.windowMinutes,
                    copy.windowPrimary,
                  )}
                </Text>
                <Text style={[typography.captionMedium, { color: colors.text }]}>
                  {formatPercent(account.rateLimits.primary.usedPercent)}
                </Text>
              </View>
              <ProgressBar
                value={account.rateLimits.primary.usedPercent}
                accessibilityLabel={formatRateWindowLabel(
                  copy,
                  account.rateLimits.primary.windowMinutes,
                  copy.windowPrimary,
                )}
              />
              <Text
                style={[typography.footnote, { color: colors.textTertiary }]}
              >
                {copy.resetsIn}:{" "}
                {formatCountdown(
                  account.rateLimits.primary.resetsAt,
                  account.rateLimits.primary.resetAfterSeconds,
                )}
              </Text>
            </View>
          ) : null}
          {account.rateLimits.secondary ? (
            <View style={styles.smallGap}>
              <View style={styles.between}>
                <Text style={[typography.caption, { color: colors.text }]}>
                  {formatRateWindowLabel(
                    copy,
                    account.rateLimits.secondary.windowMinutes,
                    copy.windowSecondary,
                  )}
                </Text>
                <Text style={[typography.captionMedium, { color: colors.text }]}>
                  {formatPercent(account.rateLimits.secondary.usedPercent)}
                </Text>
              </View>
              <ProgressBar
                value={account.rateLimits.secondary.usedPercent}
                accessibilityLabel={formatRateWindowLabel(
                  copy,
                  account.rateLimits.secondary.windowMinutes,
                  copy.windowSecondary,
                )}
              />
              <Text
                style={[typography.footnote, { color: colors.textTertiary }]}
              >
                {copy.resetsIn}:{" "}
                {formatCountdown(
                  account.rateLimits.secondary.resetsAt,
                  account.rateLimits.secondary.resetAfterSeconds,
                )}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {account && hasCreditsOrSpendDetails ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.separator,
            },
          ]}
        >
          <Text style={[typography.bodySemibold, { color: colors.text }]}>
            {copy.creditsSection}
          </Text>
          {account.credits?.balance ? (
            <Text style={[typography.caption, { color: colors.text }]}>
              {copy.balanceLabel}: {account.credits.balance}
            </Text>
          ) : null}
          {account.spendControl?.usedPercent !== undefined ? (
            <View style={styles.smallGap}>
              <Text
                style={[typography.caption, { color: colors.textSecondary }]}
              >
                {formatPercent(account.spendControl.usedPercent)}{" "}
                {copy.usedSuffix}
              </Text>
              <ProgressBar
                value={account.spendControl.usedPercent}
                accessibilityLabel={copy.creditsSection}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      {account?.resetCredits ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.separator,
            },
          ]}
        >
          <View style={styles.between}>
            <Text style={[typography.bodySemibold, { color: colors.text }]}>
              {copy.resetCreditsSection}
            </Text>
            <Text style={[typography.caption, { color: colors.accent }]}>
              {account.resetCredits.availableCount} {copy.resetCreditsAvailable}
            </Text>
          </View>
          {account.resetCredits.credits.length === 0 ? (
            account.resetCredits.availableCount === 0 ? (
              <Text
                style={[typography.caption, { color: colors.textSecondary }]}
              >
                {copy.noResetCredits}
              </Text>
            ) : null
          ) : (
            account.resetCredits.credits.map((credit) => {
              const usable = credit.status.toLowerCase() === "available";
              return (
                <View key={credit.id} style={styles.between}>
                  <View>
                    <Text style={[typography.caption, { color: colors.text }]}>
                      {credit.resetType}
                    </Text>
                    <Text
                      style={[
                        typography.footnote,
                        { color: colors.textTertiary },
                      ]}
                    >
                      {credit.status}
                    </Text>
                  </View>
                  {usable ? (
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
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {account ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.separator,
            },
          ]}
        >
          <Text style={[typography.bodySemibold, { color: colors.text }]}>
            {copy.statsSection}
          </Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {copy.localThreads}: {account.localStats.totalThreads} ·{" "}
            {copy.localTokens}: {formatTokens(account.localStats.totalTokens)}
          </Text>
          {dailyBuckets.length > 0 ? (
            <View style={styles.barsRow}>
              {dailyBuckets.map((bucket) => (
                <View
                  key={bucket.startDate}
                  style={[
                    styles.barItem,
                    {
                      height: Math.max(
                        6,
                        Math.round((bucket.tokens / peakBucket) * 44),
                      ),
                      backgroundColor: colors.accent,
                    },
                  ]}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <SignInNative model={model} copy={copy} />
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
  smallGap: { gap: spacing.xs },
  between: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  barsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 4,
    height: 48,
  },
  barItem: { flex: 1, borderRadius: 3 },
});
