import type { CodexAccountStatus } from "../shared/contract";
import { formatTokens, type CodexLabels } from "../shared/translations";

interface StatsAndMagpieSectionProps {
  account: CodexAccountStatus;
  copy: CodexLabels;
}

export function StatsAndMagpieSection({
  account,
  copy,
}: StatsAndMagpieSectionProps) {
  const dailyBuckets = account.profileUsage?.dailyBuckets?.slice(-14) ?? [];
  const peakBucket = dailyBuckets.reduce(
    (highest, bucket) => Math.max(highest, bucket.tokens),
    1,
  );

  return (
    <>
      <section className="codex-plugin-section">
        <div className="codex-plugin-section-head">
          <span>{copy.statsSection}</span>
        </div>
        <div className="codex-plugin-stats-grid">
          <div className="codex-plugin-stat-box">
            <span className="codex-plugin-stat-label">{copy.localThreads}</span>
            <span className="codex-plugin-stat-value">
              {account.localStats.totalThreads}
            </span>
          </div>
          <div className="codex-plugin-stat-box">
            <span className="codex-plugin-stat-label">{copy.localTokens}</span>
            <span className="codex-plugin-stat-value">
              {formatTokens(account.localStats.totalTokens)}
            </span>
          </div>
          {account.profileUsage?.lifetimeTokens !== undefined ? (
            <div className="codex-plugin-stat-box">
              <span className="codex-plugin-stat-label">
                {copy.lifetimeTokens}
              </span>
              <span className="codex-plugin-stat-value">
                {formatTokens(account.profileUsage.lifetimeTokens)}
              </span>
            </div>
          ) : null}
          {account.profileUsage?.peakDailyTokens !== undefined ? (
            <div className="codex-plugin-stat-box">
              <span className="codex-plugin-stat-label">{copy.peakDaily}</span>
              <span className="codex-plugin-stat-value">
                {formatTokens(account.profileUsage.peakDailyTokens)}
              </span>
            </div>
          ) : null}
        </div>
        {dailyBuckets.length > 0 ? (
          <div>
            <span className="codex-plugin-muted">{copy.dailyUsageTitle}</span>
            <div className="codex-plugin-bars" aria-label={copy.dailyUsageTitle}>
              {dailyBuckets.map((bucket) => (
                <div
                  key={bucket.startDate}
                  className="codex-plugin-bar-col"
                  title={`${bucket.startDate}: ${formatTokens(bucket.tokens)}`}
                  style={{
                    height: `${Math.max(8, Math.round((bucket.tokens / peakBucket) * 100))}%`,
                  }}
                />
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {account.magpie?.detected ? (
        <section className="codex-plugin-section">
          <div className="codex-plugin-section-head">
            <span>{copy.magpieSection}</span>
            <span
              className="codex-plugin-chip"
              data-tone={account.magpie.gatewayReachable ? "ok" : "warn"}
            >
              {account.magpie.gatewayReachable
                ? copy.magpieReachable
                : account.magpie.gatewayConfigured
                  ? copy.magpieConfigured
                  : copy.magpieDetected}
            </span>
          </div>
          {account.magpie.baseUrl ? (
            <span className="codex-plugin-muted codex-plugin-mono">
              {account.magpie.baseUrl}
            </span>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
