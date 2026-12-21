import { useState } from "react";
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatefulButton,
  useIsDarkMode,
  useTranslation,
} from "@liyanlabs/plugin-ui";
import { useCodexWorkspace } from "../shared/hooks";
import type {
  CapsuleExtensionProps,
  CodexClientContext,
} from "../shared/hostTypes";
import {
  formatPercent,
  formatRateWindowBadge,
  homeKindLabel,
  labels,
} from "../shared/translations";
import { ConversationPane } from "./ConversationPane";
import { ThreadRail } from "./ThreadRail";
import { UsageAccountPanel } from "./UsageAccountPanel";

type CompactPane = "threads" | "chat" | "usage";

export interface CodexWorkspaceViewProps extends CapsuleExtensionProps {
  context: CodexClientContext;
}

export function CodexWorkspaceView({
  context,
  address,
  visible,
  onAddressChange,
}: CodexWorkspaceViewProps) {
  const { i18n } = useTranslation();
  const isDark = useIsDarkMode();
  const copy = labels(i18n.resolvedLanguage);
  const model = useCodexWorkspace(context, {
    address,
    visible,
    onAddressChange,
  });
  const [usageOpen, setUsageOpen] = useState(true);
  const [compactPane, setCompactPane] = useState<CompactPane>("threads");

  const runtime = model.overview.value?.overview.runtime;
  const primaryWindow = model.accountStatus?.rateLimits?.primary;
  const secondaryWindow = model.accountStatus?.rateLimits?.secondary;
  const refreshState =
    model.connections.state === "failed"
      ? "error"
      : model.isRefreshing
        ? "loading"
        : "idle";

  const openThread = (threadId: string) => {
    model.selectThread(threadId);
    setCompactPane("chat");
  };

  const startNewThread = () => {
    model.selectThread(null);
    setCompactPane("chat");
  };

  return (
    <section
      className="codex-plugin-root"
      data-theme={isDark ? "dark" : "light"}
      aria-label={copy.title}
    >
      <header className="codex-plugin-topbar">
        <div className="codex-plugin-brand">
          <h2>{copy.title}</h2>
          {runtime?.version ? (
            <span className="codex-plugin-chip codex-plugin-mono">
              v{runtime.version}
            </span>
          ) : null}
        </div>

        <div className="codex-plugin-controls">
          {model.connections.value.length > 0 ? (
            <Select
              value={model.connectionId}
              onValueChange={model.selectConnection}
            >
              <SelectTrigger size="sm" aria-label={copy.connection}>
                <SelectValue placeholder={copy.chooseConnection} />
              </SelectTrigger>
              <SelectContent>
                {model.connections.value.map((connection) => (
                  <SelectItem key={connection.id} value={connection.id}>
                    {connection.label}
                    {connection.state === "active"
                      ? ""
                      : ` · ${connection.state}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          {model.homes.length > 0 ? (
            <Select
              value={model.activeHomeId}
              onValueChange={model.selectHome}
            >
              <SelectTrigger size="sm" aria-label={copy.home}>
                <SelectValue placeholder={copy.chooseHome} />
              </SelectTrigger>
              <SelectContent>
                {model.homes.map((home) => (
                  <SelectItem key={home.homeId} value={home.homeId}>
                    {home.label} · {homeKindLabel(copy, home.kind)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>

        <div className="codex-plugin-topbar-actions">
          {model.accountStatus ? (
            <button
              type="button"
              className="codex-plugin-quota-pill"
              onClick={() => {
                setUsageOpen((open) => !open);
                setCompactPane("usage");
              }}
            >
              {model.accountStatus.planType ? (
                <strong>{model.accountStatus.planType}</strong>
              ) : null}
              {primaryWindow !== undefined ? (
                <span>
                  {formatRateWindowBadge(primaryWindow.windowMinutes, "5h")}{" "}
                  {formatPercent(primaryWindow.usedPercent)}
                </span>
              ) : null}
              {secondaryWindow !== undefined ? (
                <span>
                  {formatRateWindowBadge(secondaryWindow.windowMinutes, "7d")}{" "}
                  {formatPercent(secondaryWindow.usedPercent)}
                </span>
              ) : null}
            </button>
          ) : null}

          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!model.available}
            onClick={startNewThread}
          >
            {copy.newThread}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={usageOpen ? "default" : "outline"}
            onClick={() => {
              setUsageOpen((open) => !open);
              setCompactPane((pane) => (pane === "usage" ? "chat" : "usage"));
            }}
          >
            {copy.usage}
          </Button>

          <StatefulButton
            type="button"
            size="sm"
            variant="outline"
            state={refreshState}
            loadingText={copy.refreshing}
            errorText={copy.retry}
            successText={copy.refreshed}
            onClick={model.refreshAll}
          >
            {copy.refresh}
          </StatefulButton>
        </div>
      </header>

      {model.connections.state === "failed" ? (
        <div className="codex-plugin-banner" data-tone="error" role="alert">
          {copy.connectionsFailed}
        </div>
      ) : null}
      {model.connections.state === "live" &&
      model.connections.value.length === 0 ? (
        <div className="codex-plugin-banner" data-tone="warn">
          {copy.noConnections}
        </div>
      ) : null}
      {model.connectionId && !model.available ? (
        <div className="codex-plugin-banner" data-tone="error" role="alert">
          {copy.unavailable}
        </div>
      ) : null}
      {runtime && !runtime.available ? (
        <div className="codex-plugin-banner" data-tone="error" role="alert">
          {runtime.error || copy.runtimeMissing}
        </div>
      ) : runtime && !runtime.appServerSupported ? (
        <div className="codex-plugin-banner" data-tone="warn">
          {copy.runtimeNoAppServer}
        </div>
      ) : null}
      {model.actionError ? (
        <div className="codex-plugin-banner" data-tone="error" role="alert">
          {model.actionError}
        </div>
      ) : null}

      <nav className="codex-plugin-mobile-nav" aria-label={copy.title}>
        {(["threads", "chat", "usage"] as const).map((pane) => (
          <button
            key={pane}
            type="button"
            className="codex-plugin-pill-btn"
            aria-pressed={compactPane === pane}
            onClick={() => setCompactPane(pane)}
          >
            {pane === "threads"
              ? copy.tabsThreads
              : pane === "chat"
                ? copy.tabsChat
                : copy.tabsUsage}
          </button>
        ))}
      </nav>

      <div
        className="codex-plugin-body"
        data-usage-open={usageOpen ? "true" : "false"}
        data-compact-pane={compactPane}
      >
        <ThreadRail
          model={model}
          copy={copy}
          onSelectThread={openThread}
        />
        <ConversationPane model={model} copy={copy} />
        {usageOpen ? <UsageAccountPanel model={model} copy={copy} /> : null}
      </div>
    </section>
  );
}
