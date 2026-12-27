import { useState } from "react";
import { Button, Loader } from "@liyanlabs/plugin-ui";
import type { CodexAccountStatus, CodexRateWindow } from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  authModeLabel,
  formatClockTime,
  formatCreditsNotice,
  formatPercent,
  formatPlanLabel,
  formatRateWindowLabel,
  formatResetPhrase,
  formatShortDate,
  formatTokens,
  type CodexLabels,
} from "../shared/translations";
import { SignInSection } from "./SignInSection";

function meterTone(percent: number): "warn" | "error" | undefined {
  if (percent >= 90) return "error";
  if (percent >= 75) return "warn";
  return undefined;
}

function QuotaMeter({
  label,
  window,
  copy,
  showUsedSuffix,
}: {
  label: string;
  window: CodexRateWindow;
  copy: CodexLabels;
  showUsedSuffix?: boolean;
}) {
  const clamped = Math.min(100, Math.max(0, window.usedPercent));
  return (
    <div className="codex-plugin-meter">
      <div className="codex-plugin-meter-row">
        <span className="codex-plugin-meter-label">{label}</span>
        <span className="codex-plugin-meter-val">
          {formatPercent(clamped)}
          {showUsedSuffix ? ` ${copy.usedSuffix}` : ""}
        </span>
      </div>
      <div className="codex-plugin-meter-track">
        <div
          className="codex-plugin-meter-fill"
          data-tone={meterTone(clamped)}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="codex-plugin-meter-foot">
        {formatResetPhrase(copy, window.resetsAt, window.resetAfterSeconds)}
      </span>
    </div>
  );
}

function SparklineBars({
  account,
  copy,
  compact,
}: {
  account: CodexAccountStatus;
  copy: CodexLabels;
  compact?: boolean;
}) {
  const buckets = account.profileUsage?.dailyBuckets?.slice(-14) ?? [];
  if (buckets.length === 0) return null;
  const peak = buckets.reduce((max, item) => Math.max(max, item.tokens), 0);
  const denom = Math.max(peak, 1);
  return (
    <div
      className="codex-plugin-bars"
      data-compact={compact ? "true" : "false"}
      aria-label={copy.dailyUsageTitle}
    >
      {buckets.map((bucket) => {
        const heightPct =
          bucket.tokens <= 0
            ? 10
            : Math.max(12, Math.round((bucket.tokens / denom) * 100));
        return (
          <div
            key={bucket.startDate}
            className="codex-plugin-bar-col"
            data-peak={peak > 0 && bucket.tokens === peak ? "true" : "false"}
            title={`${bucket.startDate}: ${formatTokens(bucket.tokens)}`}
            style={{ height: `${heightPct}%` }}
          />
        );
      })}
    </div>
  );
}

function MeaningfulExtras({
  model,
  account,
  copy,
}: {
  model: CodexWorkspaceModel;
  account: CodexAccountStatus;
  copy: CodexLabels;
}) {
  const usableCredits = (account.resetCredits?.credits ?? []).filter(
    (credit) => credit.status.toLowerCase() === "available",
  );
  const creditsNotice = formatCreditsNotice(copy, account);

  if (!creditsNotice && usableCredits.length === 0) {
    return null;
  }

  return (
    <>
      {creditsNotice ? (
        <div className="codex-plugin-credit-row">
          <span className="codex-plugin-muted">{copy.creditsSection}</span>
          <span className="codex-plugin-mono">{creditsNotice}</span>
        </div>
      ) : null}
      {usableCredits.map((credit) => (
        <div key={credit.id} className="codex-plugin-credit-row">
          <span>
            {copy.resetCreditsSection} · {credit.resetType}
          </span>
          <Button
            type="button"
            size="xs"
            variant="secondary"
            disabled={Boolean(model.consumingCreditId)}
            onClick={() => void model.consumeResetCredit(credit.id)}
          >
            {model.consumingCreditId === credit.id
              ? copy.consuming
              : copy.consumeCredit}
          </Button>
        </div>
      ))}
    </>
  );
}

export function UsageStatusStrip({
  model,
  copy,
}: {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}) {
  const [expanded, setExpanded] = useState(false);
  const account = model.accountStatus;
  const runtime = model.overview.value?.overview.runtime;
  const activeHome = model.homes.find((home) => home.homeId === model.activeHomeId);
  const isDetailOpen = expanded || Boolean(model.loginState);

  if (model.accountResource.status === "loading" && !account) {
    return (
      <section className="codex-plugin-status-strip" aria-label={copy.usage}>
        <div className="codex-plugin-thread-meta">
          <Loader size={14} aria-hidden />
          <span>{copy.loadingUsage}</span>
        </div>
      </section>
    );
  }

  if (!account) {
    return null;
  }

  const isSignedOut = account.authMode === "none";
  const primary = account.rateLimits?.primary;
  const secondary = account.rateLimits?.secondary;
  const totalTokens =
    account.profileUsage?.lifetimeTokens ?? account.localStats.totalTokens;
  const peakDaily = account.profileUsage?.peakDailyTokens;

  return (
    <section className="codex-plugin-status-strip" aria-label={copy.usage}>
      {account.codexHeld ? (
        <div className="codex-plugin-inline-alert" role="alert">
          {account.holdReason || copy.heldBanner}
        </div>
      ) : null}

      <div className="codex-plugin-status-top">
        <div className="codex-plugin-plan-id">
          <span className="codex-plugin-plan-badge">
            <span
              className="codex-plugin-dot"
              data-tone={isSignedOut ? "warn" : "ok"}
            />
            {formatPlanLabel(copy, account)}
          </span>
          <span className="codex-plugin-plan-meta">
            {[
              account.email,
              account.workspaceName,
              account.subscriptionActiveUntil
                ? `${copy.activeUntil} ${formatShortDate(account.subscriptionActiveUntil)}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>

        {!isSignedOut ? (
          <button
            type="button"
            className="codex-plugin-quiet-btn"
            aria-expanded={isDetailOpen}
            onClick={() => setExpanded((current) => !current)}
          >
            <span>{isDetailOpen ? copy.hideTrends : copy.usageTrends}</span>
            <svg
              width="11"
              height="11"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              style={{
                transform: isDetailOpen ? "rotate(180deg)" : undefined,
                transition: "transform 140ms ease",
              }}
            >
              <path
                d="M3 4.5l3 3 3-3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        ) : null}
      </div>

      {isSignedOut ? (
        <SignInSection model={model} copy={copy} />
      ) : primary || secondary ? (
        <div className="codex-plugin-meters-grid">
          {primary ? (
            <QuotaMeter
              label={formatRateWindowLabel(
                copy,
                primary.windowMinutes,
                copy.windowPrimary,
              )}
              window={primary}
              copy={copy}
              showUsedSuffix
            />
          ) : null}
          {secondary ? (
            <QuotaMeter
              label={formatRateWindowLabel(
                copy,
                secondary.windowMinutes,
                copy.windowSecondary,
              )}
              window={secondary}
              copy={copy}
              showUsedSuffix
            />
          ) : null}
        </div>
      ) : null}

      {!isSignedOut ? (
        <MeaningfulExtras model={model} account={account} copy={copy} />
      ) : null}

      {!isSignedOut && isDetailOpen ? (
        <div className="codex-plugin-status-extra">
          <div className="codex-plugin-extra-row">
            <div className="codex-plugin-extra-stats">
              <span className="codex-plugin-extra-title">
                {copy.recent14Days}
              </span>
              <span className="codex-plugin-extra-nums">
                <strong>{account.localStats.totalThreads}</strong>{" "}
                {copy.localThreads} ·{" "}
                <strong>{formatTokens(totalTokens)}</strong> {copy.tokensLabel}
                {peakDaily !== undefined ? (
                  <>
                    {" "}
                    · {copy.peakDaily}{" "}
                    <strong>{formatTokens(peakDaily)}</strong>
                  </>
                ) : null}
              </span>
            </div>
            <SparklineBars account={account} copy={copy} compact />
          </div>

          <SignInSection model={model} copy={copy} />

          <div className="codex-plugin-env-foot">
            <span>
              {[
                runtime?.version ? `Codex CLI v${runtime.version}` : null,
                activeHome?.label,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {account.fetchedAt ? (
              <span>
                {copy.updatedAt} {formatClockTime(account.fetchedAt)}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function UsagePopoverContent({
  model,
  copy,
}: {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}) {
  const account = model.accountStatus;
  const runtime = model.overview.value?.overview.runtime;

  if (!account) {
    return (
      <div className="codex-plugin-thread-meta">
        <Loader size={14} aria-hidden />
        <span>{copy.loadingUsage}</span>
      </div>
    );
  }

  const primary = account.rateLimits?.primary;
  const secondary = account.rateLimits?.secondary;
  const totalTokens =
    account.profileUsage?.lifetimeTokens ?? account.localStats.totalTokens;

  return (
    <>
      {account.codexHeld ? (
        <div className="codex-plugin-inline-alert" role="alert">
          {account.holdReason || copy.heldBanner}
        </div>
      ) : null}

      <div className="codex-plugin-qpop-head">
        <div>
          <div className="codex-plugin-qpop-email">
            {account.email || formatPlanLabel(copy, account)}
          </div>
          <div className="codex-plugin-qpop-sub">
            {[
              formatPlanLabel(copy, account),
              account.workspaceName,
              account.subscriptionActiveUntil
                ? `${copy.activeUntil} ${formatShortDate(account.subscriptionActiveUntil)}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        <span
          className="codex-plugin-chip"
          data-tone={account.authMode === "none" ? "warn" : "ok"}
        >
          {authModeLabel(copy, account.authMode)}
        </span>
      </div>

      {primary || secondary ? (
        <div className="codex-plugin-qpop-section">
          {primary ? (
            <QuotaMeter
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
            <QuotaMeter
              label={formatRateWindowLabel(
                copy,
                secondary.windowMinutes,
                copy.windowSecondary,
              )}
              window={secondary}
              copy={copy}
            />
          ) : null}
        </div>
      ) : null}

      <div className="codex-plugin-qpop-section">
        <div className="codex-plugin-meter-row">
          <span className="codex-plugin-muted">{copy.recent14Days}</span>
          <span className="codex-plugin-extra-nums">
            <strong>{account.localStats.totalThreads}</strong> {copy.tabsThreads}{" "}
            · <strong>{formatTokens(totalTokens)}</strong>
          </span>
        </div>
        <SparklineBars account={account} copy={copy} />
      </div>

      <MeaningfulExtras model={model} account={account} copy={copy} />
      <SignInSection model={model} copy={copy} />

      <div className="codex-plugin-env-foot">
        <span>{runtime?.version ? `Codex v${runtime.version}` : copy.title}</span>
        <button
          type="button"
          className="codex-plugin-quiet-btn"
          style={{ height: 22, padding: "0 6px" }}
          onClick={model.refreshAll}
        >
          {copy.refresh}
        </button>
      </div>
    </>
  );
}
