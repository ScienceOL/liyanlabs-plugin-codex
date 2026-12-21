import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  capabilityKey,
  decodeModelsList,
  decodeThreadsList,
  type CodexModelsList,
  type CodexThreadSummary,
} from "./contract";
import type {
  ClientModuleConnection,
  ClientModuleToolCall,
  ClientModuleToolResult,
  CodexClientContext,
  ResourceSnapshot,
} from "./hostTypes";

const emptySnapshot: ResourceSnapshot<never> = {
  status: "none",
  value: undefined,
  failure: undefined,
};
const emptySource = {
  getSnapshot: () => emptySnapshot,
  subscribe: () => () => {},
};

export function linkAbortSignal(
  parent: AbortSignal,
  controller: AbortController,
): () => void {
  const abort = () => controller.abort();
  parent.addEventListener("abort", abort, { once: true });
  if (parent.aborted) abort();
  return () => parent.removeEventListener("abort", abort);
}

export function invokeCodexAction(
  ctx: CodexClientContext,
  input: ClientModuleToolCall,
  signal: AbortSignal,
): Promise<ClientModuleToolResult> {
  if (!ctx.tools.callAction) {
    return Promise.reject(
      new Error("Write actions are not available in this view"),
    );
  }
  return ctx.tools.callAction(input, { signal });
}

export function useResource<Value>(
  ctx: CodexClientContext,
  address: string | null,
): ResourceSnapshot<Value> {
  const source = useMemo(
    () => (address ? ctx.resources.source<Value>(address) : emptySource),
    [ctx, address],
  );
  const snapshot = useSyncExternalStore(
    source.subscribe,
    source.getSnapshot,
    source.getSnapshot,
  );
  useEffect(() => {
    if (!address) return;
    const controller = new AbortController();
    const unlink = linkAbortSignal(ctx.signal, controller);
    const release = ctx.resources.pin(address, controller.signal);
    return () => {
      controller.abort();
      release();
      unlink();
    };
  }, [ctx, address]);
  return snapshot;
}

export function useStickyResource<Value>(
  ctx: CodexClientContext,
  address: string | null,
  scopeKey: string,
): ResourceSnapshot<Value> {
  const snapshot = useResource<Value>(ctx, address);
  const [retained, setRetained] = useState<{
    scope: string;
    value: Value;
  } | null>(null);
  useEffect(() => {
    if (!address) {
      setRetained(null);
      return;
    }
    if (snapshot.value !== undefined) {
      setRetained({ scope: scopeKey, value: snapshot.value });
    }
  }, [address, scopeKey, snapshot.value]);
  if (!address) return snapshot;
  if (snapshot.value !== undefined) return snapshot;
  if (retained && retained.scope === scopeKey) {
    return {
      status: snapshot.status,
      value: retained.value,
      failure: snapshot.failure,
    };
  }
  return snapshot;
}

export function useConnections(ctx: CodexClientContext) {
  const [value, setValue] = useState<ClientModuleConnection[]>([]);
  const [state, setState] = useState<"loading" | "live" | "failed">("loading");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const unlink = linkAbortSignal(ctx.signal, controller);
    setState("loading");
    ctx.connections
      .list(capabilityKey, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setValue(result);
          setState("live");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setValue([]);
          setState("failed");
        }
      });
    return () => {
      controller.abort();
      unlink();
    };
  }, [ctx, revision]);

  return {
    value,
    state,
    refresh: useCallback(() => setRevision((current) => current + 1), []),
  };
}

export function useModelsList(
  ctx: CodexClientContext,
  connectionId: string,
  available: boolean,
  homeId: string,
  refreshTick: number,
) {
  const [data, setData] = useState<CodexModelsList | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!available || !connectionId) {
      setData(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const unlink = linkAbortSignal(ctx.signal, controller);
    setLoading(true);
    const args: Record<string, unknown> = {};
    if (homeId) args.homeId = homeId;
    ctx.tools
      .call(
        {
          capabilityKey,
          connectionId,
          toolName: "codex.models.list",
          arguments: args,
        },
        { signal: controller.signal },
      )
      .then((reply) => {
        if (!controller.signal.aborted) {
          setData(decodeModelsList(reply));
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => {
      controller.abort();
      unlink();
    };
  }, [ctx, connectionId, available, homeId, refreshTick]);

  return { data, loading };
}

export interface ThreadsQueryState {
  search: string;
  archived: boolean;
  cwd: string;
}

export function useThreadsList(
  ctx: CodexClientContext,
  connectionId: string,
  available: boolean,
  homeId: string,
  query: ThreadsQueryState,
  refreshTick: number,
) {
  const [threads, setThreads] = useState<CodexThreadSummary[]>([]);
  const [workspaces, setWorkspaces] = useState<string[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cursorRef = useRef<string | undefined>(undefined);

  const buildArgs = useCallback(
    (cursor?: string): Record<string, unknown> => {
      const args: Record<string, unknown> = {
        archived: query.archived,
        limit: 30,
      };
      if (homeId) args.homeId = homeId;
      if (query.search.trim()) args.search = query.search.trim();
      if (query.cwd) args.cwd = query.cwd;
      if (cursor) args.cursor = cursor;
      return args;
    },
    [homeId, query.archived, query.cwd, query.search],
  );

  useEffect(() => {
    if (!available || !connectionId) {
      setThreads([]);
      setWorkspaces([]);
      setNextCursor(undefined);
      cursorRef.current = undefined;
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    const unlink = linkAbortSignal(ctx.signal, controller);
    setLoading(true);
    setError(null);
    ctx.tools
      .call(
        {
          capabilityKey,
          connectionId,
          toolName: "codex.threads.list",
          arguments: buildArgs(),
        },
        { signal: controller.signal },
      )
      .then((reply) => {
        if (controller.signal.aborted) return;
        const decoded = decodeThreadsList(reply);
        setThreads(decoded.threads);
        setWorkspaces(decoded.workspaces);
        setNextCursor(decoded.nextCursor);
        cursorRef.current = decoded.nextCursor;
        setTotal(decoded.total);
        setLoading(false);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : String(caught));
        setLoading(false);
      });
    return () => {
      controller.abort();
      unlink();
    };
  }, [ctx, connectionId, available, buildArgs, refreshTick]);

  const loadMore = useCallback(async () => {
    const cursor = cursorRef.current;
    if (!available || !connectionId || !cursor || loadingMore) return;
    const controller = new AbortController();
    const unlink = linkAbortSignal(ctx.signal, controller);
    setLoadingMore(true);
    try {
      const reply = await ctx.tools.call(
        {
          capabilityKey,
          connectionId,
          toolName: "codex.threads.list",
          arguments: buildArgs(cursor),
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      const decoded = decodeThreadsList(reply);
      setThreads((existing) => {
        const seen = new Set(existing.map((entry) => entry.id));
        const appended = decoded.threads.filter((entry) => !seen.has(entry.id));
        return [...existing, ...appended];
      });
      setWorkspaces(decoded.workspaces);
      setNextCursor(decoded.nextCursor);
      cursorRef.current = decoded.nextCursor;
      setTotal(decoded.total);
    } catch (caught) {
      if (!controller.signal.aborted) {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    } finally {
      setLoadingMore(false);
      unlink();
    }
  }, [available, buildArgs, connectionId, ctx, loadingMore]);

  return {
    threads,
    workspaces,
    nextCursor,
    total,
    loading,
    loadingMore,
    error,
    loadMore,
  };
}
