import { useState } from "react";
import { Button, Loader } from "@liyanlabs/plugin-ui";
import type { CodexWorkspaceModel } from "../shared/hooks";
import type { CodexLabels } from "../shared/translations";

interface SignInSectionProps {
  model: CodexWorkspaceModel;
  copy: CodexLabels;
}

export function SignInSection({ model, copy }: SignInSectionProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const loginState = model.loginState;

  const copyDeviceCode = async (userCode: string) => {
    try {
      await navigator.clipboard?.writeText(userCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <section className="codex-plugin-section">
      <div className="codex-plugin-section-head">
        <span>{copy.signInSection}</span>
      </div>
      <div className="codex-plugin-approval-actions">
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={!model.available || loginState?.state === "pending"}
          onClick={() => void model.startLogin("browser_pkce")}
        >
          {copy.signInBrowser}
        </Button>
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={!model.available || loginState?.state === "pending"}
          onClick={() => void model.startLogin("device_code")}
        >
          {copy.signInDevice}
        </Button>
      </div>
      {loginState ? (
        <div className="codex-plugin-device-box">
          <div className="codex-plugin-meter-row">
            <span>
              {loginState.state === "pending"
                ? copy.loginPending
                : loginState.state === "completed"
                  ? copy.loginCompleted
                  : loginState.state === "cancelled"
                    ? copy.loginCancelled
                    : loginState.error || copy.loginFailed}
            </span>
            {loginState.state === "pending" ? (
              <Loader size={14} aria-hidden />
            ) : null}
          </div>
          {loginState.userCode ? (
            <div className="codex-plugin-meter-row">
              <div>
                <div className="codex-plugin-muted">{copy.deviceCodeLabel}</div>
                <div className="codex-plugin-device-code codex-plugin-mono">
                  {loginState.userCode}
                </div>
              </div>
              <Button
                type="button"
                size="xs"
                variant="secondary"
                onClick={() => void copyDeviceCode(loginState.userCode!)}
              >
                {copiedCode ? copy.copied : copy.copyCode}
              </Button>
            </div>
          ) : null}
          {loginState.verificationUrl ? (
            <a
              href={loginState.verificationUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {copy.openVerification}
            </a>
          ) : null}
          {loginState.state === "pending" ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => void model.cancelLogin()}
            >
              {copy.cancelSignIn}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
