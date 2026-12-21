import { Button, Loader } from "@liyanlabs/plugin-ui";
import type { CodexRateWindow } from "../shared/contract";
import type { CodexWorkspaceModel } from "../shared/hooks";
import {
  authModeLabel,
  formatClockTime,
  formatCountdown,
  formatPercent,
  formatRateWindowLabel,
  formatShortDate,
  type CodexLabels,
} from "../shared/translations";
import { SignInSection } from "./SignInSection";
import { StatsAndMagpieSection } from "./StatsAndMagpieSection";

interface UsageAccountPanelProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

function meterTone(percent: number): "warn" | "error" | undefined {
  if (percent >= 90) return "error";
  if (percent >= 75) return "warn";
  return undefined;
}

function RateWindowMeter({
  label,
  window,
  copy,
}: {
  label: string;
  window: CodexRateWindow;
  copy: CodexLabels;
}) {
  const clamped = Math.min(100, Math.max(0, window.usedPercent));
  return (
    <div className="codex-plugin-meter">
      <div className="codex-plugin-meter-row">
        <span>{label}</span>
        <strong>
          {formatPercent(clamped)} {copy.usedSuffix}
        </strong>
      </div>
      <div className="codex-plugin-meter-track">
        <div
          className="codex-plugin-meter-fill"
          data-tone={meterTone(clamped)}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="codex-plugin-muted">
        {copy.resetsIn}:{" "}
        {formatCountdown(window.resetsAt, window.resetAfterSeconds)}
      </span>
    </div>
  );
}

export function UsageAccountPanel({ model, copy }: UsageAccountPanelProps) {
  const account = model.accountStatus;
  const modelUsageEntries = Object.entries(account?.modelUsage ?? {});
  const hasCreditsOrSpendDetails = Boolean(
    account?.credits?.unlimited ||
      account?.credits?.balance ||
      account?.credits?.overageLimitReached ||
      account?.spendControl?.reached ||
      account?.spendControl?.usedPercent !== undefined,
  );

  return (
    <aside className="codex-plugin-usage" aria-label={copy.usage}>
      {model.accountResource.status === "loading" && !account ? (
        <div className="codex-plugin-thread-meta">
          <Loader size={14} aria-hidden />
          <span>{copy.loadingUsage}</span>
        </div>
      ) : null}

      {account?.codexHeld ? (
        <div className="codex-plugin-banner" data-tone="error" role="alert">
          <span>{account.holdReason || copy.heldBanner}</span>
        </div>
      ) : null}

      <section className="codex-plugin-section">
        <div className="codex-plugin-section-head">
          <span>{copy.accountSection}</span>
          {account ? (
            <span
              className="codex-plugin-chip"
              data-tone={account.authMode === "none" ? "warn" : "ok"}
            >
              {authModeLabel(copy, account.authMode)}
            </span>
          ) : null}
        </div>
        {account?.email ? <strong>{account.email}</strong> : null}
        {account?.planType ? (
          <div className="codex-plugin-meter-row">
            <span className="codex-plugin-muted">{copy.planLabel}</span>
            <span>
              {account.planType}
              {account.workspaceName ? ` · ${account.workspaceName}` : ""}
            </span>
          </div>
        ) : null}
        {account?.subscriptionActiveUntil ? (
          <div className="codex-plugin-meter-row">
            <span className="codex-plugin-muted">{copy.activeUntil}</span>
            <span>{formatShortDate(account.subscriptionActiveUntil)}</span>
          </div>
        ) : null}
        {account?.fetchedAt ? (
          <span className="codex-plugin-muted">
            {copy.updatedAt} · {formatClockTime(account.fetchedAt)}
          </span>
        ) : null}
      </section>

      {account?.rateLimits &&
      (account.rateLimits.primary || account.rateLimits.secondary) ? (
        <section className="codex-plugin-section">
          <div className="codex-plugin-section-head">
            <span>{copy.rateLimitsSection}</span>
            {account.rateLimits.limitName ? (
              <span className="codex-plugin-chip">
                {account.rateLimits.limitName}
              </span>
            ) : null}
          </div>
          {account.rateLimits.primary ? (
            <RateWindowMeter
              label={formatRateWindowLabel(
                copy,
                account.rateLimits.primary.windowMinutes,
                copy.windowPrimary,
              )}
              window={account.rateLimits.primary}
              copy={copy}
            />
          ) : null}
          {account.rateLimits.secondary ? (
            <RateWindowMeter
              label={formatRateWindowLabel(
                copy,
                account.rateLimits.secondary.windowMinutes,
                copy.windowSecondary,
              )}
              window={account.rateLimits.secondary}
              copy={copy}
            />
          ) : null}
        </section>
      ) : null}

      {account && hasCreditsOrSpendDetails ? (
        <section className="codex-plugin-section">
          <div className="codex-plugin-section-head">
            <span>{copy.creditsSection}</span>
            {account.credits?.unlimited ? (
              <span className="codex-plugin-chip" data-tone="ok">
                {copy.unlimitedCredits}
              </span>
            ) : null}
          </div>
          {account.credits?.balance ? (
            <div className="codex-plugin-meter-row">
              <span className="codex-plugin-muted">{copy.balanceLabel}</span>
              <strong className="codex-plugin-mono">
                {account.credits.balance}
              </strong>
            </div>
          ) : null}
          {account.credits?.overageLimitReached ? (
            <span className="codex-plugin-chip" data-tone="error">
              {copy.overageReached}
            </span>
          ) : null}
          {account?.spendControl &&
          (account.spendControl.reached ||
            account.spendControl.usedPercent !== undefined) ? (
            <div className="codex-plugin-meter">
              <div className="codex-plugin-meter-row">
                <span>{account.spendControl.source ?? copy.creditsSection}</span>
                <strong>
                  {formatPercent(account.spendControl.usedPercent)}
                </strong>
              </div>
              {account.spendControl.usedPercent !== undefined ? (
                <div className="codex-plugin-meter-track">
                  <div
                    className="codex-plugin-meter-fill"
                    data-tone={meterTone(account.spendControl.usedPercent)}
                    style={{
                      width: `${Math.min(100, Math.max(0, account.spendControl.usedPercent))}%`,
                    }}
                  />
                </div>
              ) : null}
              {account.spendControl.reached ? (
                <span className="codex-plugin-chip" data-tone="error">
                  {copy.spendReached}
                </span>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {modelUsageEntries.length > 0 ? (
        <section className="codex-plugin-section">
          <div className="codex-plugin-section-head">
            <span>{copy.modelAvailabilitySection}</span>
          </div>
          <div className="codex-plugin-thread-meta">
            {modelUsageEntries.map(([modelName, state]) => (
              <span
                key={modelName}
                className="codex-plugin-chip"
                data-tone={state.available ? "ok" : "warn"}
              >
                {modelName} ·{" "}
                {state.available ? copy.modelAvailable : copy.modelLimited}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {account?.resetCredits ? (
        <section className="codex-plugin-section">
          <div className="codex-plugin-section-head">
            <span>{copy.resetCreditsSection}</span>
            <span className="codex-plugin-chip" data-tone="busy">
              {account.resetCredits.availableCount} {copy.resetCreditsAvailable}
            </span>
          </div>
          {account.resetCredits.credits.length === 0 ? (
            account.resetCredits.availableCount === 0 ? (
              <span className="codex-plugin-muted">{copy.noResetCredits}</span>
            ) : null
          ) : (
            account.resetCredits.credits.map((credit) => {
              const busy = model.consumingCreditId === credit.id;
              const usable = credit.status.toLowerCase() === "available";
              return (
                <div key={credit.id} className="codex-plugin-meter-row">
                  <div>
                    <div>{credit.resetType}</div>
                    <span className="codex-plugin-muted">
                      {credit.status}
                      {credit.expiresAt
                        ? ` · ${formatShortDate(credit.expiresAt)}`
                        : ""}
                    </span>
                  </div>
                  {usable ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      disabled={busy || Boolean(model.consumingCreditId)}
                      onClick={() => void model.consumeResetCredit(credit.id)}
                    >
                      {busy ? copy.consuming : copy.consumeCredit}
                    </Button>
                  ) : null}
                </div>
              );
            })
          )}
        </section>
      ) : null}

      {account ? <StatsAndMagpieSection account={account} copy={copy} /> : null}
      <SignInSection model={model} copy={copy} />
    </aside>
  );
}
