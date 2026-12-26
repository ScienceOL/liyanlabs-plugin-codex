import { useState } from "react";
import {
  StatefulButton,
  useIsDarkMode,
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

export interface CodexSettingsViewProps {
  context: CodexClientContext;
}

export function CodexSettingsView({ context }: CodexSettingsViewProps) {
  const { i18n } = useTranslation();
  const isDark = useIsDarkMode();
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

  const refreshState =
    overview.status === "failed"
      ? "error"
      : overview.status === "loading"
        ? "loading"
        : "idle";

  return (
    <div
      className="codex-plugin-root codex-plugin-settings"
      data-theme={isDark ? "dark" : "light"}
    >
      <div className="codex-plugin-settings-head">
        <div className="codex-plugin-settings-title">
          <h3>{copy.settingsTitle}</h3>
          <p className="codex-plugin-muted">{copy.settingsSubtitle}</p>
        </div>
        <StatefulButton
          type="button"
          size="sm"
          variant="outline"
          state={refreshState}
          loadingText={copy.refreshing}
          errorText={copy.retry}
          successText={copy.refreshed}
          onClick={() => setRefreshTick((tick) => tick + 1)}
        >
          {copy.refresh}
        </StatefulButton>
      </div>

      {failureMessage ? (
        <div className="codex-plugin-banner" data-tone="error" role="alert">
          {failureMessage || copy.overviewFailed}
        </div>
      ) : null}

      <div className="codex-plugin-section">
        <div className="codex-plugin-section-head">
          <span>{copy.settingsRuntimeSection}</span>
          {runtime ? (
            <span
              className="codex-plugin-chip"
              data-tone={runtime.available ? "ok" : "error"}
            >
              {runtime.available
                ? copy.settingsRuntimeReady
                : copy.settingsRuntimeUnavailable}
            </span>
          ) : null}
        </div>
        {!runtime && overview.status === "loading" ? (
          <p className="codex-plugin-muted">{copy.settingsChecking}</p>
        ) : runtime ? (
          <div className="codex-plugin-settings-chips">
            {runtime.version ? (
              <span className="codex-plugin-chip codex-plugin-mono">
                v{runtime.version}
              </span>
            ) : null}
            <span
              className="codex-plugin-chip"
              data-tone={runtime.appServerSupported ? "ok" : "warn"}
            >
              {runtime.appServerSupported
                ? copy.settingsAppServerReady
                : copy.settingsAppServerMissing}
            </span>
            {!runtime.available ? (
              <p className="codex-plugin-muted">
                {runtime.error || copy.settingsInstallHint}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="codex-plugin-muted">{copy.settingsInstallHint}</p>
        )}
      </div>

      <div className="codex-plugin-section">
        <div className="codex-plugin-section-head">
          <span>{copy.settingsHomesSection}</span>
          <span className="codex-plugin-chip">{homes.length}</span>
        </div>
        {homes.length === 0 ? (
          <p className="codex-plugin-muted">{copy.settingsHomesEmpty}</p>
        ) : (
          <div className="codex-plugin-settings-homes">
            {homes.map((home) => (
              <div key={home.homeId} className="codex-plugin-settings-home">
                <div className="codex-plugin-settings-home-row">
                  <strong>{home.label}</strong>
                  <span className="codex-plugin-chip">
                    {homeKindLabel(copy, home.kind)}
                  </span>
                  {home.homeId === defaultHomeId ? (
                    <span className="codex-plugin-chip" data-tone="ok">
                      {copy.settingsDefaultBadge}
                    </span>
                  ) : null}
                  <span className="codex-plugin-chip">
                    {authModeLabel(copy, home.authMode)}
                  </span>
                  {home.planType ? (
                    <span className="codex-plugin-chip">{home.planType}</span>
                  ) : null}
                </div>
                <div className="codex-plugin-settings-home-meta codex-plugin-muted">
                  {home.email ? <span>{home.email}</span> : null}
                  {home.defaultModel ? (
                    <span className="codex-plugin-mono">{home.defaultModel}</span>
                  ) : null}
                  {home.distro ? <span>WSL: {home.distro}</span> : null}
                  {home.magpieDetected ? <span>{copy.magpieSection}</span> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
