import {
  capabilityKey,
  decodeAccountStatus,
  decodeOverview,
  type AccountSnapshot,
  type OverviewSnapshot,
} from "./contract";
import type { ClientModuleContext } from "./hostTypes";

export type CodexResourceContext = Pick<
  ClientModuleContext<never>,
  "resources" | "tools" | "signal" | "effect"
>;

export const resourcePollIntervalMs = 30_000;

const root = `liyanlabs-resource://${capabilityKey}/`;

type Snapshot = OverviewSnapshot | AccountSnapshot;

function buildAddress(pathname: string, params: Record<string, string>): string {
  return root + pathname + "?" + new URLSearchParams(params).toString();
}

export function overviewResourceAddress(
  connectionId: string,
  refreshTick = 0,
): string {
  return buildAddress("overview", {
    connection: connectionId,
    refresh: String(refreshTick),
  });
}

export function accountResourceAddress(
  connectionId: string,
  homeId: string,
  refreshTick = 0,
  forceRefresh = false,
): string {
  return buildAddress("account", {
    connection: connectionId,
    home: homeId,
    refresh: String(refreshTick),
    force: forceRefresh ? "1" : "0",
  });
}

function sleepWithSignal(signal: AbortSignal, delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(finish, delayMs);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    }
    signal.addEventListener("abort", finish, { once: true });
    if (signal.aborted) finish();
  });
}

function parseResourceAddress(address: string): {
  connectionId: string;
  pathname: string;
  homeId: string;
  forceRefresh: boolean;
} {
  const parsed = new URL(address);
  const connectionId = parsed.searchParams.get("connection") ?? "";
  if (
    parsed.protocol !== "liyanlabs-resource:" ||
    parsed.hostname !== capabilityKey ||
    !connectionId
  ) {
    throw new Error("Select an online Codex device connection");
  }
  return {
    connectionId,
    pathname: parsed.pathname,
    homeId: parsed.searchParams.get("home") ?? "",
    forceRefresh: parsed.searchParams.get("force") === "1",
  };
}

export function registerCodexResources(ctx: CodexResourceContext): void {
  ctx.resources.register<Snapshot>({
    protocol: capabilityKey,
    async *open(address, { signal }) {
      try {
        const parsed = parseResourceAddress(address);
        if (parsed.pathname !== "/overview" && parsed.pathname !== "/account") {
          throw new Error(`Unknown Codex resource: ${parsed.pathname}`);
        }
        let firstIteration = true;
        while (!signal.aborted) {
          try {
            if (parsed.pathname === "/overview") {
              const result = await ctx.tools.call(
                {
                  capabilityKey,
                  connectionId: parsed.connectionId,
                  toolName: "codex.overview",
                  arguments: {},
                },
                { signal },
              );
              yield {
                ok: true,
                value: { overview: decodeOverview(result), receivedAt: Date.now() },
              };
            } else {
              const args: Record<string, unknown> = {};
              if (parsed.homeId) args.homeId = parsed.homeId;
              if (firstIteration && parsed.forceRefresh) args.refresh = true;
              const result = await ctx.tools.call(
                {
                  capabilityKey,
                  connectionId: parsed.connectionId,
                  toolName: "codex.account.status",
                  arguments: args,
                },
                { signal },
              );
              yield {
                ok: true,
                value: {
                  account: decodeAccountStatus(result),
                  receivedAt: Date.now(),
                },
              };
            }
          } catch (error) {
            if (signal.aborted) return;
            yield { ok: false, error };
          }
          firstIteration = false;
          await sleepWithSignal(signal, resourcePollIntervalMs);
        }
      } catch (error) {
        if (!signal.aborted) yield { ok: false, error };
      }
    },
  });
}
