export interface CapsuleExtensionDefinition {
  readonly id: string;
  readonly kind: string;
  readonly multiple?: boolean;
  readonly keepMounted?: boolean;
  readonly patterns?: readonly string[];
  readonly priority?: "extension" | "builtin" | "fallback";
  readonly canOpen?: (address: string) => boolean;
  readonly title: (address: string) => string;
  readonly icon?: string;
  readonly initialAddress?: string;
  readonly workspaceAddress?: string;
  readonly autoOpenOnTools?: readonly string[];
}

export interface CapsuleExtensionProps {
  readonly registerCloseGuard?: (guard: () => Promise<boolean>) => () => void;
  readonly onAddressChange?: (address: string) => void;
  readonly address?: string;
  readonly resourceVersion?: number;
  readonly active?: boolean;
  readonly visible?: boolean;
  readonly sessionId?: string | null;
  readonly projectId?: string | null;
}

export interface ResourceSnapshot<Value> {
  readonly status: "none" | "loading" | "live" | "failed";
  readonly value: Value | undefined;
  readonly failure: unknown;
}

export interface ResourceSource<Value> {
  getSnapshot(): ResourceSnapshot<Value>;
  subscribe(listener: () => void): () => void;
}

export type ResourceFrame<Value> =
  | { ok: true; value: Value }
  | { ok: false; error: unknown };

export interface ResourceProvider<Value = unknown> {
  readonly protocol: string;
  open(
    address: string,
    context: { signal: AbortSignal },
  ): AsyncIterable<ResourceFrame<Value>>;
}

export interface PluginResources {
  register<Value>(provider: ResourceProvider<Value>): () => Promise<void>;
  source<Value = unknown>(address: string): ResourceSource<Value>;
  pin(address: string, signal: AbortSignal): () => void;
}

export interface ClientModuleToolCall {
  capabilityKey: string;
  connectionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
}

export type ClientModuleToolContentBlock =
  | { type: "text"; text: string }
  | { type: "json"; json: Record<string, unknown> }
  | { type: "image"; data: string; mimeType: string };

export interface ClientModuleToolResult {
  content: ClientModuleToolContentBlock[];
  isError: boolean;
}

export interface ClientModuleConnection {
  id: string;
  label: string;
  state: "active" | "offline" | "error" | "unavailable" | "disconnected" | string;
}

export interface ClientModuleAccessSnapshot {
  readonly mode: "personal" | "shared";
  readonly role: "viewer" | "operator" | "manager";
  readonly isOwner: boolean;
  readonly canOperate: boolean;
  readonly canManage: boolean;
}

export interface ClientModuleAccessContext extends ClientModuleAccessSnapshot {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ClientModuleAccessSnapshot;
}

export interface ClientModuleContext<Body, SettingsBody = Body> {
  readonly signal: AbortSignal;
  readonly effect: (
    factory: () => void | (() => void | Promise<void>),
  ) => () => Promise<void>;
  readonly sidebarRightTabs: {
    register(definition: CapsuleExtensionDefinition, Body: Body): () => void;
  };
  readonly settings?: {
    register(Body: SettingsBody): () => Promise<void>;
  };
  readonly resources: PluginResources;
  readonly connections?: {
    list(
      capabilityKey: string,
      options?: { signal?: AbortSignal },
    ): Promise<ClientModuleConnection[]>;
  };
  readonly tools: {
    call(
      input: ClientModuleToolCall,
      options?: { signal?: AbortSignal },
    ): Promise<ClientModuleToolResult>;
    callAction?: (
      input: ClientModuleToolCall,
      options?: { signal?: AbortSignal },
    ) => Promise<ClientModuleToolResult>;
  };
  readonly access?: ClientModuleAccessContext;
  readonly identity?: string;
  readonly installationId?: string;
}

export type CodexClientContext = Pick<
  ClientModuleContext<never, never>,
  "resources" | "tools" | "effect" | "signal"
>;

export function isConfirmationCancelled(error: unknown): boolean {
  return (
    error instanceof Error && error.name === "ClientModuleConfirmationCancelled"
  );
}
