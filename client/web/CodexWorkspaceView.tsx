import { useEffect, useRef, useState } from "react";
import { useIsDarkMode, useTranslation } from "@liyanlabs/plugin-ui";
import { useCodexWorkspace } from "../shared/hooks";
import type {
  CapsuleExtensionProps,
  CodexClientContext,
} from "../shared/hostTypes";
import {
  folderBaseName,
  formatPercent,
  formatPlanLabel,
  formatRateWindowBadge,
  formatRelativeTime,
  homeKindLabel,
  labels,
} from "../shared/translations";
import { CodexHubView } from "./CodexHubView";
import { ConversationPane } from "./ConversationPane";
import { UsagePopoverContent } from "./UsageSummary";

type HeaderPopover = "home" | "switcher" | "quota" | null;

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
  const [openPopover, setOpenPopover] = useState<HeaderPopover>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  const runtime = model.overview.value?.overview.runtime;
  const activeHome = model.homes.find(
    (home) => home.homeId === model.activeHomeId,
  );
  const activeThreadSummary =
    model.conversation.threadRead?.thread ??
    model.threadsList.threads.find(
      (entry) => entry.id === model.selectedThreadId,
    );
  const primaryWindow = model.accountStatus?.rateLimits?.primary;
  const secondaryWindow = model.accountStatus?.rateLimits?.secondary;
  const inThread = Boolean(model.selectedThreadId);

  useEffect(() => {
    if (!openPopover) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target as Node)
      ) {
        setOpenPopover(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenPopover(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openPopover]);

  const openThread = (threadId: string) => {
    setOpenPopover(null);
    model.selectThread(threadId);
  };

  const goBackToHub = () => {
    setOpenPopover(null);
    model.selectThread(null);
  };

  const planDisplay = model.accountStatus
    ? formatPlanLabel(copy, model.accountStatus)
    : null;

  return (
    <section
      className="codex-plugin-root"
      data-theme={isDark ? "dark" : "light"}
      aria-label={copy.title}
    >
      <header className="codex-plugin-topbar" ref={headerRef}>
        <div className="codex-plugin-topbar-left">
          {inThread ? (
            <>
              <button
                type="button"
                className="codex-plugin-quiet-btn"
                onClick={goBackToHub}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden
                >
                  <path
                    d="M10 3.5L5.5 8 10 12.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>{copy.allThreads}</span>
              </button>
              <span className="codex-plugin-divider-v" />
              <button
                type="button"
                className="codex-plugin-quiet-btn"
                data-open={openPopover === "switcher" ? "true" : "false"}
                aria-label={copy.switchThread}
                aria-expanded={openPopover === "switcher"}
                style={{ maxWidth: 460 }}
                onClick={() =>
                  setOpenPopover((current) =>
                    current === "switcher" ? null : "switcher",
                  )
                }
              >
                <span className="codex-plugin-title">
                  {activeThreadSummary?.title || copy.untitledThread}
                </span>
                {activeThreadSummary?.cwd ? (
                  <span className="codex-plugin-muted" style={{ fontSize: 12 }}>
                    {folderBaseName(activeThreadSummary.cwd)}
                  </span>
                ) : null}
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  style={{ flexShrink: 0 }}
                  aria-hidden
                >
                  <path
                    d="M3 4.5l3 3 3-3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </>
          ) : (
            <>
              <h2 className="codex-plugin-title">{copy.title}</h2>
              {model.homes.length > 0 ? (
                <>
                  <span className="codex-plugin-divider-v" />
                  <div style={{ position: "relative" }}>
                    <button
                      type="button"
                      className="codex-plugin-quiet-btn"
                      data-open={openPopover === "home" ? "true" : "false"}
                      aria-label={copy.home}
                      aria-expanded={openPopover === "home"}
                      onClick={() =>
                        setOpenPopover((current) =>
                          current === "home" ? null : "home",
                        )
                      }
                    >
                      <span>{activeHome?.label ?? copy.chooseHome}</span>
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 12 12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        aria-hidden
                      >
                        <path
                          d="M3 4.5l3 3 3-3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                    {openPopover === "home" ? (
                      <div
                        className="codex-plugin-popover codex-plugin-menu-popover"
                        role="menu"
                        style={{ top: 34, left: 0, width: 220 }}
                      >
                        {model.homes.map((home) => (
                          <button
                            key={home.homeId}
                            type="button"
                            role="menuitem"
                            className="codex-plugin-menu-item"
                            onClick={() => {
                              model.selectHome(home.homeId);
                              setOpenPopover(null);
                            }}
                          >
                            <span>
                              {home.label} · {homeKindLabel(copy, home.kind)}
                            </span>
                            <span>
                              {home.homeId === model.activeHomeId ? "✓" : ""}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>

        <div className="codex-plugin-topbar-right">
          {inThread && model.accountStatus ? (
            <button
              type="button"
              className="codex-plugin-quota-pill"
              data-open={openPopover === "quota" ? "true" : "false"}
              aria-label={copy.usage}
              aria-expanded={openPopover === "quota"}
              onClick={() =>
                setOpenPopover((current) =>
                  current === "quota" ? null : "quota",
                )
              }
            >
              <span
                className="codex-plugin-dot"
                data-tone={
                  model.accountStatus.authMode === "none" ? "warn" : "ok"
                }
              />
              {planDisplay ? <strong>{planDisplay}</strong> : null}
              {primaryWindow !== undefined ? (
                <span>
                  {formatRateWindowBadge(primaryWindow.windowMinutes, "5h")}{" "}
                  {formatPercent(primaryWindow.usedPercent)}
                </span>
              ) : null}
              {secondaryWindow !== undefined ? (
                <>
                  <span className="codex-plugin-sep">·</span>
                  <span>
                    {formatRateWindowBadge(secondaryWindow.windowMinutes, "7d")}{" "}
                    {formatPercent(secondaryWindow.usedPercent)}
                  </span>
                </>
              ) : null}
            </button>
          ) : null}

          <button
            type="button"
            className="codex-plugin-icon-btn"
            aria-label={copy.refresh}
            title={copy.refresh}
            disabled={model.isRefreshing}
            onClick={model.refreshAll}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className={model.isRefreshing ? "codex-plugin-spin" : undefined}
              aria-hidden
            >
              <path
                d="M13.2 8a5.2 5.2 0 1 1-1.3-3.4M13.2 2.8v2.6h-2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {openPopover === "switcher" ? (
          <div
            className="codex-plugin-popover codex-plugin-switcher-popover"
            role="menu"
            aria-label={copy.switchThread}
          >
            <div className="codex-plugin-switcher-label">
              {copy.switchThread}
            </div>
            {model.threadsList.threads.map((thread) => (
              <button
                key={thread.id}
                type="button"
                role="menuitem"
                className="codex-plugin-switcher-item"
                data-active={
                  thread.id === model.selectedThreadId ? "true" : "false"
                }
                onClick={() => openThread(thread.id)}
              >
                <span className="codex-plugin-switcher-title">
                  {thread.title || copy.untitledThread}
                </span>
                <span className="codex-plugin-switcher-sub">
                  {[
                    thread.cwd ? folderBaseName(thread.cwd) : null,
                    formatRelativeTime(copy, thread.updatedAt),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {openPopover === "quota" ? (
          <div
            className="codex-plugin-popover codex-plugin-quota-popover"
            role="dialog"
            aria-label={copy.usage}
          >
            <UsagePopoverContent model={model} copy={copy} />
          </div>
        ) : null}
      </header>

      {model.overviewError ? (
        <div className="codex-plugin-banner" data-tone="error" role="alert">
          {model.overviewError || copy.overviewFailed}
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

      {inThread ? (
        <ConversationPane model={model} copy={copy} />
      ) : (
        <CodexHubView
          model={model}
          copy={copy}
          onSelectThread={openThread}
        />
      )}
    </section>
  );
}
