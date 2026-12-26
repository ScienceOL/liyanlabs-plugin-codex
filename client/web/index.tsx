import type { ComponentType } from "react";
import type {
  CapsuleExtensionProps,
  ClientModuleContext,
} from "../shared/hostTypes";
import { codexPanel } from "../shared/panel";
import { registerCodexResources } from "../shared/resources";
import { CodexSettingsView } from "./CodexSettingsView";
import { CodexWorkspaceView } from "./CodexWorkspaceView";
import { styles } from "./styles";

export function apply(
  ctx: ClientModuleContext<ComponentType<CapsuleExtensionProps>, ComponentType>,
  config: Record<string, unknown> = {},
): void {
  if (config && Object.keys(config).length > 0) {
    throw new Error("Codex client configuration must be empty");
  }
  registerCodexResources(ctx);
  ctx.effect(() => {
    const styleElement = document.createElement("style");
    styleElement.dataset.liyanCodex = "true";
    styleElement.textContent = styles;
    document.head.append(styleElement);
    return () => styleElement.remove();
  });
  if (ctx.access?.mode !== "shared") {
    ctx.settings?.register(() => <CodexSettingsView context={ctx} />);
  }
  ctx.sidebarRightTabs.register(codexPanel, (props) => (
    <CodexWorkspaceView context={ctx} {...props} />
  ));
}
