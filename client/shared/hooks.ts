import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  capabilityKey,
  decodeAuthLoginState,
  decodeResetConsume,
  decodeThreadManage,
  type AccountSnapshot,
  type CodexAccountStatus,
  type CodexAuthLoginState,
  type CodexLoginMode,
  type CodexRateLimits,
  type OverviewSnapshot,
} from "./contract";
import { isConfirmationCancelled, type CodexClientContext } from "./hostTypes";
import { parseCodexAddress, threadAddress, workspaceAddress } from "./panel";
import { accountResourceAddress, overviewResourceAddress } from "./resources";
import { useCodexConversation } from "./useCodexConversation";
import {
  invokeCodexAction,
  linkAbortSignal,
  useConnections,
  useModelsList,
  useStickyResource,
  useThreadsList,
  type ThreadsQueryState,
} from "./useCodexResources";

export type {
  RespondApprovalInput,
  SendTurnInput,
  StartThreadInput,
} from "./useCodexConversation";

export const loginPollIntervalMs = 1500;

export interface CodexWorkspaceHookOptions {
  address?: string;
  visible?: boolean;
  onAddressChange?: (address: string) => void;
}

export function useCodexWorkspace(
  ctx: CodexClientContext,
  options: CodexWorkspaceHookOptions = {},
) {
  const { address, visible: visibleProp, onAddressChange } = options;
  const visible = visibleProp !== false;
  const parsedAddress = useMemo(
    () => parseCodexAddress(address),
    [address],
  );

  const connections = useConnections(ctx);
  const [selectedConnectionId, setSelectedConnectionId] = useState("");
  const [selectionEpoch, setSelectionEpoch] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [accountForceRefresh, setAccountForceRefresh] = useState(false);
  const [threadsRefreshTick, setThreadsRefreshTick] = useState(0);
  const [selectedHomeId, setSelectedHomeId] = useState(
    parsedAddress?.kind === "thread" ? (parsedAddress.homeId ?? "") : "",
  );
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    parsedAddress?.kind === "thread" ? (parsedAddress.threadId ?? null) : null,
  );
  const [threadQuery, setThreadQuery] = useState<ThreadsQueryState>({
    search: "",
    archived: false,
    cwd: "",
  });
  const [liveRateLimits, setLiveRateLimits] = useState<
    CodexRateLimits | undefined
  >(undefined);
  const [loginState, setLoginState] = useState<CodexAuthLoginState | null>(null);
  const [consumingCreditId, setConsumingCreditId] = useState<string | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [managingThreadId, setManagingThreadId] = useState<string | null>(null);

  const actionControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (parsedAddress?.kind === "thread" && parsedAddress.threadId) {
      if (parsedAddress.homeId) setSelectedHomeId(parsedAddress.homeId);
      setSelectedThreadId(parsedAddress.threadId);
    }
  }, [parsedAddress]);

  const selectedConnectionExists = connections.value.some(
    (entry) => entry.id === selectedConnectionId,
  );
  const connectionId = selectedConnectionExists
    ? selectedConnectionId
    : (connections.value.find((entry) => entry.state === "active")?.id ??
      connections.value[0]?.id ??
      "");
  const connection = connections.value.find(
    (entry) => entry.id === connectionId,
  );
  const available = connection?.state === "active";
  const scopeKey = available ? `${selectionEpoch}:${connectionId}` : "";

  useEffect(() => {
    const controller = new AbortController();
    actionControllerRef.current = controller;
    const unlink = linkAbortSignal(ctx.signal, controller);
    setLoginState(null);
    setLiveRateLimits(undefined);
    setActionError(null);
    return () => {
      controller.abort();
      if (actionControllerRef.current === controller) {
        actionControllerRef.current = null;
      }
      unlink();
    };
  }, [ctx, connectionId, available]);

  const overview = useStickyResource<OverviewSnapshot>(
    ctx,
    visible && available && connectionId
      ? overviewResourceAddress(connectionId, refreshTick)
      : null,
    scopeKey,
  );

  const homes = overview.value?.overview.homes ?? [];
  const activeHomeId = useMemo(() => {
    if (
      selectedHomeId &&
      (homes.length === 0 ||
        homes.some((home) => home.homeId === selectedHomeId))
    ) {
      return selectedHomeId;
    }
    return overview.value?.overview.defaultHomeId ?? homes[0]?.homeId ?? "";
  }, [homes, overview.value?.overview.defaultHomeId, selectedHomeId]);

  const accountScopeKey = `${scopeKey}:${activeHomeId}`;
  const accountResource = useStickyResource<AccountSnapshot>(
    ctx,
    visible && available && connectionId && activeHomeId
      ? accountResourceAddress(
          connectionId,
          activeHomeId,
          refreshTick,
          accountForceRefresh,
        )
      : null,
    accountScopeKey,
  );

  const accountStatus: CodexAccountStatus | undefined = useMemo(() => {
    const base = accountResource.value?.account;
    if (!base) return undefined;
    if (!liveRateLimits) return base;
    return { ...base, rateLimits: liveRateLimits };
  }, [accountResource.value?.account, liveRateLimits]);

  const models = useModelsList(
    ctx,
    connectionId,
    available,
    activeHomeId,
    refreshTick,
  );

  const threadsList = useThreadsList(
    ctx,
    connectionId,
    available,
    activeHomeId,
    threadQuery,
    refreshTick + threadsRefreshTick,
  );

  const handleThreadStarted = useCallback(
    (threadId: string) => {
      setSelectedThreadId(threadId);
      setThreadsRefreshTick((tick) => tick + 1);
      if (activeHomeId) {
        onAddressChange?.(threadAddress(activeHomeId, threadId));
      }
    },
    [activeHomeId, onAddressChange],
  );

  const handleTurnFinished = useCallback(() => {
    setThreadsRefreshTick((tick) => tick + 1);
    setRefreshTick((tick) => tick + 1);
  }, []);

  const conversation = useCodexConversation({
    ctx,
    connectionId,
    available,
    homeId: activeHomeId,
    selectedThreadId,
    visible,
    refreshTick,
    onThreadStarted: handleThreadStarted,
    onTurnFinished: handleTurnFinished,
    onRateLimits: setLiveRateLimits,
  });

  const pendingLoginId =
    loginState?.state === "pending" ? loginState.loginId : null;

  useEffect(() => {
    if (!visible || !available || !connectionId || !pendingLoginId) {
      return;
    }
    const controller = new AbortController();
    const unlink = linkAbortSignal(ctx.signal, controller);
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const pollLogin = async () => {
      if (controller.signal.aborted) return;
      try {
        const reply = await ctx.tools.call(
          {
            capabilityKey,
            connectionId,
            toolName: "codex.auth.login_status",
            arguments: { loginId: pendingLoginId },
          },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        const next = decodeAuthLoginState(reply);
        setLoginState(next);
        if (next.state === "pending") {
          timerId = setTimeout(() => void pollLogin(), loginPollIntervalMs);
        } else if (next.state === "completed") {
          setAccountForceRefresh(true);
          setRefreshTick((tick) => tick + 1);
        }
      } catch (caught) {
        if (!controller.signal.aborted) {
          setActionError(
            caught instanceof Error ? caught.message : String(caught),
          );
        }
      }
    };

    timerId = setTimeout(() => void pollLogin(), loginPollIntervalMs);
    return () => {
      controller.abort();
      if (timerId !== null) clearTimeout(timerId);
      unlink();
    };
  }, [visible, available, connectionId, ctx, pendingLoginId]);

  const selectConnection = useCallback((nextId: string) => {
    setSelectedConnectionId(nextId);
    setSelectedThreadId(null);
    setSelectionEpoch((epoch) => epoch + 1);
  }, []);

  const selectHome = useCallback(
    (nextHomeId: string) => {
      setSelectedHomeId(nextHomeId);
      setSelectedThreadId(null);
      setLiveRateLimits(undefined);
      setAccountForceRefresh(false);
      setLoginState(null);
      setThreadQuery((current) => ({ ...current, cwd: "" }));
      onAddressChange?.(workspaceAddress);
    },
    [onAddressChange],
  );

  const selectThread = useCallback(
    (threadId: string | null) => {
      setSelectedThreadId(threadId);
      if (threadId && activeHomeId) {
        onAddressChange?.(threadAddress(activeHomeId, threadId));
      } else {
        onAddressChange?.(workspaceAddress);
      }
    },
    [activeHomeId, onAddressChange],
  );

  const refreshAll = useCallback(() => {
    setActionError(null);
    setLiveRateLimits(undefined);
    setAccountForceRefresh(true);
    connections.refresh();
    setRefreshTick((tick) => tick + 1);
  }, [connections]);

  const manageThread = useCallback(
    async (
      threadId: string,
      action: "rename" | "archive" | "unarchive" | "fork",
      name?: string,
    ): Promise<boolean> => {
      const controller = actionControllerRef.current;
      if (!available || !connectionId || !controller) return false;
      setManagingThreadId(threadId);
      setActionError(null);
      const args: Record<string, unknown> = { threadId, action };
      if (activeHomeId) args.homeId = activeHomeId;
      if (name !== undefined) args.name = name;
      try {
        const reply = await invokeCodexAction(
          ctx,
          {
            capabilityKey,
            connectionId,
            toolName: "codex.thread.manage",
            arguments: args,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return false;
        const managed = decodeThreadManage(reply);
        setThreadsRefreshTick((tick) => tick + 1);
        if (managed.action === "fork" && managed.newThreadId) {
          selectThread(managed.newThreadId);
        } else if (selectedThreadId === threadId) {
          setRefreshTick((tick) => tick + 1);
        }
        return true;
      } catch (caught) {
        if (!controller.signal.aborted && !isConfirmationCancelled(caught)) {
          setActionError(
            caught instanceof Error ? caught.message : String(caught),
          );
        }
        return false;
      } finally {
        setManagingThreadId(null);
      }
    },
    [activeHomeId, available, connectionId, ctx, selectThread, selectedThreadId],
  );

  const deleteThread = useCallback(
    async (threadId: string): Promise<boolean> => {
      const controller = actionControllerRef.current;
      if (!available || !connectionId || !controller) return false;
      setManagingThreadId(threadId);
      setActionError(null);
      const args: Record<string, unknown> = { threadId };
      if (activeHomeId) args.homeId = activeHomeId;
      try {
        await invokeCodexAction(
          ctx,
          {
            capabilityKey,
            connectionId,
            toolName: "codex.thread.delete",
            arguments: args,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return false;
        if (selectedThreadId === threadId) {
          selectThread(null);
        }
        setThreadsRefreshTick((tick) => tick + 1);
        return true;
      } catch (caught) {
        if (!controller.signal.aborted && !isConfirmationCancelled(caught)) {
          setActionError(
            caught instanceof Error ? caught.message : String(caught),
          );
        }
        return false;
      } finally {
        setManagingThreadId(null);
      }
    },
    [activeHomeId, available, connectionId, ctx, selectThread, selectedThreadId],
  );

  const consumeResetCredit = useCallback(
    async (creditId: string): Promise<boolean> => {
      const controller = actionControllerRef.current;
      if (!available || !connectionId || !controller || consumingCreditId) {
        return false;
      }
      setConsumingCreditId(creditId);
      setActionError(null);
      const args: Record<string, unknown> = { creditId };
      if (activeHomeId) args.homeId = activeHomeId;
      try {
        const reply = await invokeCodexAction(
          ctx,
          {
            capabilityKey,
            connectionId,
            toolName: "codex.quota.reset_consume",
            arguments: args,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return false;
        decodeResetConsume(reply);
        setAccountForceRefresh(true);
        setRefreshTick((tick) => tick + 1);
        return true;
      } catch (caught) {
        if (!controller.signal.aborted && !isConfirmationCancelled(caught)) {
          setActionError(
            caught instanceof Error ? caught.message : String(caught),
          );
        }
        return false;
      } finally {
        setConsumingCreditId(null);
      }
    },
    [activeHomeId, available, connectionId, consumingCreditId, ctx],
  );

  const startLogin = useCallback(
    async (mode: CodexLoginMode): Promise<boolean> => {
      const controller = actionControllerRef.current;
      if (!available || !connectionId || !controller) return false;
      setActionError(null);
      const args: Record<string, unknown> = { mode };
      if (activeHomeId) args.homeId = activeHomeId;
      try {
        const reply = await invokeCodexAction(
          ctx,
          {
            capabilityKey,
            connectionId,
            toolName: "codex.auth.login_start",
            arguments: args,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return false;
        setLoginState(decodeAuthLoginState(reply));
        return true;
      } catch (caught) {
        if (!controller.signal.aborted && !isConfirmationCancelled(caught)) {
          setActionError(
            caught instanceof Error ? caught.message : String(caught),
          );
        }
        return false;
      }
    },
    [activeHomeId, available, connectionId, ctx],
  );

  const cancelLogin = useCallback(async (): Promise<boolean> => {
    const controller = actionControllerRef.current;
    if (!available || !connectionId || !controller || !loginState?.loginId) {
      return false;
    }
    setActionError(null);
    try {
      await invokeCodexAction(
        ctx,
        {
          capabilityKey,
          connectionId,
          toolName: "codex.auth.login_cancel",
          arguments: { loginId: loginState.loginId },
        },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setLoginState((current) =>
          current ? { ...current, state: "cancelled" } : null,
        );
      }
      return true;
    } catch (caught) {
      if (!controller.signal.aborted && !isConfirmationCancelled(caught)) {
        setActionError(
          caught instanceof Error ? caught.message : String(caught),
        );
      }
      return false;
    }
  }, [available, connectionId, ctx, loginState?.loginId]);

  const isRefreshing =
    connections.state === "loading" ||
    overview.status === "loading" ||
    accountResource.status === "loading" ||
    threadsList.loading;

  return {
    connections,
    connectionId,
    selectConnection,
    available,
    overview,
    homes,
    activeHomeId,
    selectHome,
    accountResource,
    accountStatus,
    models,
    threadsList,
    threadQuery,
    setThreadQuery,
    selectedThreadId,
    selectThread,
    conversation,
    managingThreadId,
    manageThread,
    deleteThread,
    consumingCreditId,
    consumeResetCredit,
    loginState,
    startLogin,
    cancelLogin,
    actionError,
    isRefreshing,
    refreshAll,
  };
}

export type CodexWorkspaceModel = ReturnType<typeof useCodexWorkspace>;
