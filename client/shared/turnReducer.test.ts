import { describe, expect, it } from "vitest";
import type { CodexThreadRead } from "./contract";
import { appendOptimisticTurn, applyPollEvents } from "./turnReducer";

function baseThread(): CodexThreadRead {
  return {
    homeId: "default",
    thread: {
      id: "thr-1",
      title: "Fix tests",
      preview: "",
      cwd: "/repo",
      createdAt: "2026-12-21T00:00:00Z",
      updatedAt: "2026-12-21T00:00:00Z",
      archived: false,
      tokensUsed: 0,
      status: "running",
      activeExternal: false,
    },
    turns: [
      {
        id: "turn-1",
        index: 0,
        status: "running",
        items: [{ id: "user-1", type: "user_message", text: "Run tests" }],
      },
    ],
    totalTurns: 1,
    hasMore: false,
    activeTurn: { turnId: "turn-1", state: "running", cursor: 0 },
    pendingApprovals: [],
  };
}

describe("applyPollEvents", () => {
  it("incrementally folds text, reasoning, command, file_change, plan, usage, rateLimits, and approvals", () => {
    const first = applyPollEvents(baseThread(), {
      homeId: "default",
      threadId: "thr-1",
      turnId: "turn-1",
      state: "running",
      cursor: 5,
      events: [
        { cursor: 1, type: "reasoning_delta", itemId: "r-1", text: "Inspecting " },
        { cursor: 2, type: "reasoning_delta", itemId: "r-1", text: "repo" },
        {
          cursor: 3,
          type: "item_started",
          item: { id: "cmd-1", type: "command", command: "npm test", status: "running" },
        },
        { cursor: 4, type: "command_delta", itemId: "cmd-1", text: "PASS\n" },
        {
          cursor: 5,
          type: "approval_requested",
          approval: {
            approvalId: "apr-1",
            threadId: "thr-1",
            kind: "command",
            title: "Run deploy",
            summary: "Needs confirmation",
            command: "rm -rf dist",
            createdAt: "2026-12-21T00:01:00Z",
          },
        },
      ],
      pendingApprovals: [],
    });

    expect(first.turnFinished).toBe(false);
    expect(first.thread?.pendingApprovals).toHaveLength(1);
    const turn = first.thread?.turns[0];
    expect(turn?.items.find((item) => item.id === "r-1")?.summary).toBe(
      "Inspecting repo",
    );
    expect(turn?.items.find((item) => item.id === "cmd-1")?.output).toBe(
      "PASS\n",
    );

    const second = applyPollEvents(first.thread, {
      homeId: "default",
      threadId: "thr-1",
      turnId: "turn-1",
      state: "completed",
      cursor: 10,
      events: [
        { cursor: 6, type: "approval_resolved", itemId: "apr-1" },
        {
          cursor: 7,
          type: "file_change",
          item: { id: "fc-1", type: "file_change", path: "app.ts", diff: "+ok" },
        },
        { cursor: 8, type: "agent_delta", itemId: "msg-1", text: "Done." },
        {
          cursor: 9,
          type: "rate_limits",
          rateLimits: { primary: { usedPercent: 55, windowMinutes: 300 } },
        },
        {
          cursor: 10,
          type: "turn_completed",
          usage: {
            inputTokens: 100,
            cachedInputTokens: 20,
            outputTokens: 50,
            reasoningTokens: 10,
            totalTokens: 160,
          },
        },
      ],
      pendingApprovals: [],
    });

    expect(second.turnFinished).toBe(true);
    expect(second.rateLimits?.primary?.usedPercent).toBe(55);
    expect(second.thread?.activeTurn).toBeUndefined();
    expect(second.thread?.pendingApprovals).toEqual([]);
    expect(second.thread?.turns[0]?.usage?.totalTokens).toBe(160);
    expect(
      second.thread?.turns[0]?.items.find((item) => item.id === "msg-1")?.text,
    ).toBe("Done.");
  });

  it("ignores polls for a different threadId and supports optimistic turns", () => {
    const current = baseThread();
    const unchanged = applyPollEvents(current, {
      homeId: "default",
      threadId: "other-thread",
      state: "completed",
      cursor: 1,
      events: [],
      pendingApprovals: [],
    });
    expect(unchanged.thread).toBe(current);

    const optimistic = appendOptimisticTurn(null, {
      homeId: "default",
      threadId: "thr-new",
      turnId: "turn-new",
      cursor: 0,
      prompt: "Build widget",
      cwd: "/repo",
    });
    expect(optimistic.activeTurn?.state).toBe("running");
    expect(optimistic.turns[0]?.items[0]?.text).toBe("Build widget");
  });


  it("preserves monotonic turn indices and totalTurns on tail-sliced threads", () => {
    const tailSlice: CodexThreadRead = {
      homeId: "default",
      thread: {
        id: "thr-tail",
        title: "Long",
        preview: "Long",
        cwd: "/work",
        createdAt: "2026-12-21T00:00:00Z",
        updatedAt: "2026-12-21T01:00:00Z",
        archived: false,
        tokensUsed: 1000,
        status: "idle",
        activeExternal: false,
      },
      turns: [
        {
          id: "turn-99",
          index: 99,
          status: "completed",
          items: [{ id: "u99", type: "user_message", text: "msg 99" }],
        },
      ],
      totalTurns: 100,
      hasMore: true,
      pendingApprovals: [],
    };

    const withOptimistic = appendOptimisticTurn(tailSlice, {
      homeId: "default",
      threadId: "thr-tail",
      turnId: "turn-100",
      cursor: 0,
      prompt: "new prompt",
    });
    expect(withOptimistic.turns[1]?.index).toBe(100);
    expect(withOptimistic.totalTurns).toBe(101);
  });
});
