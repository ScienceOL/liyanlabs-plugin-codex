import type {
  CodexItemType,
  CodexPendingApproval,
  CodexPollEvent,
  CodexRateLimits,
  CodexThreadItem,
  CodexThreadRead,
  CodexThreadTurn,
  CodexTurnPoll,
} from "./contractTypes";

export interface PollApplyResult {
  thread: CodexThreadRead | null;
  rateLimits?: CodexRateLimits;
  turnFinished: boolean;
}

function upsertItem(
  items: readonly CodexThreadItem[],
  nextItem: CodexThreadItem,
): CodexThreadItem[] {
  const existingIndex = items.findIndex((entry) => entry.id === nextItem.id);
  if (existingIndex === -1) {
    return [...items, nextItem];
  }
  const updated = items.slice();
  updated[existingIndex] = { ...updated[existingIndex]!, ...nextItem };
  return updated;
}

function appendItemDelta(
  items: readonly CodexThreadItem[],
  itemId: string,
  type: CodexItemType,
  field: "text" | "summary" | "output",
  delta: string,
): CodexThreadItem[] {
  const existingIndex = items.findIndex((entry) => entry.id === itemId);
  if (existingIndex === -1) {
    return [...items, { id: itemId, type, [field]: delta }];
  }
  const existing = items[existingIndex]!;
  const current = existing[field] ?? "";
  const updated = items.slice();
  updated[existingIndex] = { ...existing, [field]: current + delta };
  return updated;
}

function applySingleEvent(
  turn: CodexThreadTurn,
  event: CodexPollEvent,
): CodexThreadTurn {
  const fallbackId = event.itemId ?? `${event.type}-${turn.id}`;
  switch (event.type) {
    case "agent_delta":
      return {
        ...turn,
        items: appendItemDelta(
          turn.items,
          fallbackId,
          "agent_message",
          "text",
          event.text ?? "",
        ),
      };
    case "reasoning_delta":
      return {
        ...turn,
        items: appendItemDelta(
          turn.items,
          fallbackId,
          "reasoning",
          "summary",
          event.text ?? "",
        ),
      };
    case "command_delta":
      return {
        ...turn,
        items: appendItemDelta(
          turn.items,
          fallbackId,
          "command",
          "output",
          event.text ?? "",
        ),
      };
    case "plan_delta":
      return {
        ...turn,
        items: appendItemDelta(
          turn.items,
          fallbackId,
          "plan",
          "text",
          event.text ?? "",
        ),
      };
    case "file_change":
      if (event.item) {
        return {
          ...turn,
          items: upsertItem(turn.items, { ...event.item, type: "file_change" }),
        };
      }
      return {
        ...turn,
        items: appendItemDelta(
          turn.items,
          fallbackId,
          "file_change",
          "text",
          event.text ?? "",
        ),
      };
    case "item_started":
    case "item_completed":
      if (!event.item) return turn;
      return {
        ...turn,
        items: upsertItem(turn.items, event.item),
      };
    case "token_usage":
      return event.usage ? { ...turn, usage: event.usage } : turn;
    case "error":
      return {
        ...turn,
        items: upsertItem(turn.items, {
          id: event.itemId ?? `error-${event.cursor}`,
          type: "error",
          text: event.error ?? event.text ?? "Turn error",
        }),
      };
    default:
      return turn;
  }
}

function reconcileApprovals(
  events: readonly CodexPollEvent[],
  authoritative: readonly CodexPendingApproval[],
): CodexPendingApproval[] {
  let next = authoritative.slice();
  for (const event of events) {
    if (event.type === "approval_requested" && event.approval) {
      const existingIndex = next.findIndex(
        (entry) => entry.approvalId === event.approval!.approvalId,
      );
      if (existingIndex === -1) next.push(event.approval);
      else next[existingIndex] = event.approval;
    } else if (event.type === "approval_resolved") {
      const resolvedId = event.approval?.approvalId ?? event.itemId;
      if (resolvedId) {
        next = next.filter((entry) => entry.approvalId !== resolvedId);
      }
    }
  }
  return next;
}

export function applyPollEvents(
  current: CodexThreadRead | null,
  poll: CodexTurnPoll,
): PollApplyResult {
  if (!current || current.thread.id !== poll.threadId) {
    return { thread: current, turnFinished: false };
  }
  const targetTurnId = poll.turnId ?? current.activeTurn?.turnId;
  let turns = current.turns.slice();
  let targetIndex = targetTurnId
    ? turns.findIndex((entry) => entry.id === targetTurnId)
    : -1;

  if (
    targetTurnId &&
    targetIndex === -1 &&
    (poll.events.length > 0 || poll.state === "running")
  ) {
    const lastLoadedIndex =
      turns.length > 0 ? turns[turns.length - 1]!.index : -1;
    const nextIndex = Math.max(current.totalTurns, lastLoadedIndex + 1);
    const created: CodexThreadTurn = {
      id: targetTurnId,
      index: nextIndex,
      status: poll.state,
      items: [],
      startedAt: new Date().toISOString(),
    };
    turns.push(created);
    targetIndex = turns.length - 1;
  }

  let rateLimits: CodexRateLimits | undefined;
  let sawTurnCompleted = false;
  for (const event of poll.events) {
    if (event.type === "rate_limits" && event.rateLimits) {
      rateLimits = event.rateLimits;
      continue;
    }
    if (event.type === "turn_completed") {
      sawTurnCompleted = true;
      if (event.usage && targetIndex !== -1) {
        turns[targetIndex] = { ...turns[targetIndex]!, usage: event.usage };
      }
      continue;
    }
    if (targetIndex !== -1) {
      turns[targetIndex] = applySingleEvent(turns[targetIndex]!, event);
    }
  }

  const isFinished =
    sawTurnCompleted ||
    poll.state === "completed" ||
    poll.state === "failed" ||
    poll.state === "interrupted" ||
    poll.state === "idle";

  if (targetIndex !== -1) {
    const targetTurn = turns[targetIndex]!;
    turns[targetIndex] = {
      ...targetTurn,
      status:
        poll.state === "idle" && sawTurnCompleted ? "completed" : poll.state,
      completedAt:
        isFinished && !targetTurn.completedAt
          ? new Date().toISOString()
          : targetTurn.completedAt,
    };
  }

  const activeTurn =
    poll.state === "running" && targetTurnId
      ? {
          turnId: targetTurnId,
          state: poll.state,
          cursor: poll.cursor,
          startedAt: current.activeTurn?.startedAt,
        }
      : undefined;

  const pendingApprovals = reconcileApprovals(
    poll.events,
    poll.pendingApprovals,
  );

  const nextStatus =
    poll.state === "running"
      ? "running"
      : poll.state === "failed"
        ? "error"
        : "idle";

  return {
    thread: {
      ...current,
      thread: {
        ...current.thread,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      },
      turns,
      totalTurns: Math.max(
        current.totalTurns,
        turns.length > 0 ? turns[turns.length - 1]!.index + 1 : turns.length,
      ),
      activeTurn,
      pendingApprovals,
    },
    rateLimits,
    turnFinished: isFinished && current.activeTurn?.state === "running",
  };
}

export function appendOptimisticTurn(
  current: CodexThreadRead | null,
  input: {
    homeId: string;
    threadId: string;
    turnId: string;
    cursor: number;
    prompt: string;
    cwd?: string;
    model?: string;
  },
): CodexThreadRead {
  const nowIso = new Date().toISOString();
  const userItem: CodexThreadItem = {
    id: `user-${input.turnId}`,
    type: "user_message",
    text: input.prompt,
  };
  const lastLoadedIndex =
    current && current.turns.length > 0
      ? current.turns[current.turns.length - 1]!.index
      : -1;
  const nextIndex = current
    ? Math.max(current.totalTurns, lastLoadedIndex + 1)
    : 0;
  const nextTurn: CodexThreadTurn = {
    id: input.turnId,
    index: nextIndex,
    status: "running",
    model: input.model,
    startedAt: nowIso,
    items: [userItem],
  };
  if (current && current.thread.id === input.threadId) {
    const existingIndex = current.turns.findIndex(
      (entry) => entry.id === input.turnId,
    );
    const turns =
      existingIndex === -1
        ? [...current.turns, nextTurn]
        : current.turns.slice();
    return {
      ...current,
      thread: {
        ...current.thread,
        status: "running",
        updatedAt: nowIso,
      },
      turns,
      totalTurns:
        existingIndex === -1
          ? Math.max(current.totalTurns, nextIndex + 1)
          : current.totalTurns,
      activeTurn: {
        turnId: input.turnId,
        state: "running",
        cursor: input.cursor,
        startedAt: nowIso,
      },
    };
  }
  return {
    homeId: input.homeId,
    thread: {
      id: input.threadId,
      title: input.prompt.slice(0, 60),
      preview: input.prompt.slice(0, 120),
      cwd: input.cwd ?? "",
      model: input.model,
      createdAt: nowIso,
      updatedAt: nowIso,
      archived: false,
      tokensUsed: 0,
      status: "running",
      activeExternal: false,
    },
    turns: [nextTurn],
    totalTurns: 1,
    hasMore: false,
    activeTurn: {
      turnId: input.turnId,
      state: "running",
      cursor: input.cursor,
      startedAt: nowIso,
    },
    pendingApprovals: [],
  };
}
