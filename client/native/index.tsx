import type { ComponentType } from "react";
import type {
  CapsuleExtensionProps,
  ClientModuleContext,
} from "../shared/hostTypes";
import { codexPanel } from "../shared/panel";
import { registerCodexResources } from "../shared/resources";
import { CodexWorkspaceView } from "./CodexWorkspaceView";

export function apply(
  ctx: ClientModuleContext<ComponentType<CapsuleExtensionProps>>,
  config: Record<string, unknown>,
): void {
  if (Object.keys(config).length > 0) {
    throw new Error("Codex client configuration must be empty");
  }
  registerCodexResources(ctx);
  ctx.sidebarRightTabs.register(codexPanel, (props) => (
    <CodexWorkspaceView context={ctx} {...props} />
  ));
}
