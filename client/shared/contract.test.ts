import { describe, expect, it } from "vitest";
import {
  decodeAccountStatus,
  decodeAuthLoginState,
  decodeModelsList,
  decodeOverview,
  decodeResetConsume,
  decodeThreadManage,
  decodeThreadRead,
  decodeThreadsList,
  decodeTurnPoll,
  decodeTurnStart,
} from "./contract";
import { isConfirmationCancelled } from "./hostTypes";
import {
  codexPanel,
  parseCodexAddress,
  threadAddress,
  workspaceAddress,
} from "./panel";
import { formatCountdown, formatTokens, labels } from "./translations";

function jsonReply(json: Record<string, unknown>) {
  return { content: [{ type: "json" as const, json }], isError: false };
}

describe("codex contract decoders", () => {
  it("decodes overview with multi-home and wsl metadata", () => {
    const overview = decodeOverview(
      jsonReply({
        runtime: {
          available: true,
          version: "0.174.0",
          appServerSupported: true,
        },
        defaultHomeId: "default",
        homes: [
          {
            homeId: "default",
            label: "Default Home",
            kind: "default",
            profiles: ["fast", "deep"],
            defaultModel: "gpt-5.4",
            magpieDetected: true,
            authMode: "chatgpt",
            email: "dev@example.com",
            planType: "pro",
          },
          {
            homeId: "wsl:Ubuntu",
            label: "Ubuntu",
            kind: "wsl",
            distro: "Ubuntu",
            profiles: [],
            magpieDetected: false,
            authMode: "api_key",
          },
        ],
      }),
    );
    expect(overview.runtime.version).toBe("0.174.0");
    expect(overview.homes).toHaveLength(2);
    expect(overview.homes[1]?.kind).toBe("wsl");
  });

  it("decodes full account status including rate limits, reset credits, and magpie", () => {
    const account = decodeAccountStatus(
      jsonReply({
        homeId: "default",
        authMode: "chatgpt",
        email: "dev@example.com",
        planType: "pro",
        subscriptionActiveUntil: "2027-01-15T00:00:00Z",
        codexHeld: true,
        holdReason: "Account hold active",
        rateLimits: {
          primary: { usedPercent: 42, windowMinutes: 300, resetAfterSeconds: 3600 },
          secondary: { usedPercent: 81, windowMinutes: 10080, resetAfterSeconds: 86400 },
          limitName: "codex-pro",
        },
        credits: { hasCredits: true, unlimited: false, overageLimitReached: false, balance: "$14.50" },
        spendControl: { reached: false, usedPercent: 60 },
        modelUsage: { "gpt-5.4": { available: true } },
        resetCredits: {
          availableCount: 1,
          credits: [{ id: "rc-1", resetType: "primary", status: "available" }],
        },
        profileUsage: {
          lifetimeTokens: 1200000,
          dailyBuckets: [{ startDate: "2026-12-20", tokens: 50000 }],
        },
        localStats: { totalThreads: 12, totalTokens: 420000, activeThreads: 1 },
        magpie: { detected: true, gatewayConfigured: true, gatewayReachable: true, baseUrl: "http://127.0.0.1:3425" },
        fetchedAt: "2026-12-21T10:00:00Z",
      }),
    );
    expect(account.codexHeld).toBe(true);
    expect(account.rateLimits?.primary?.usedPercent).toBe(42);
    expect(account.resetCredits?.credits[0]?.id).toBe("rc-1");
    expect(account.magpie?.gatewayReachable).toBe(true);
  });

  it("decodes threads list, thread read, turn poll, models, login, and action replies", () => {
    const list = decodeThreadsList(
      jsonReply({
        homeId: "default",
        threads: [
          {
            id: "thr-1",
            title: "Refactor parser",
            preview: "Updated AST nodes",
            cwd: "/workspace/repo",
            model: "gpt-5.4",
            createdAt: "2026-12-20T08:00:00Z",
            updatedAt: "2026-12-21T08:00:00Z",
            archived: false,
            tokensUsed: 9400,
            status: "idle",
            activeExternal: false,
          },
        ],
        nextCursor: "cursor-2",
        workspaces: ["/workspace/repo"],
      }),
    );
    expect(list.threads[0]?.id).toBe("thr-1");
    expect(list.nextCursor).toBe("cursor-2");

    const read = decodeThreadRead(
      jsonReply({
        homeId: "default",
        thread: list.threads[0],
        turns: [
          {
            id: "turn-1",
            index: 0,
            status: "completed",
            items: [{ id: "item-1", type: "user_message", text: "Hello" }],
            usage: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 20, reasoningTokens: 5, totalTokens: 35 },
          },
        ],
        totalTurns: 1,
        hasMore: false,
        pendingApprovals: [],
      }),
    );
    expect(read.turns[0]?.usage?.totalTokens).toBe(35);

    const poll = decodeTurnPoll(
      jsonReply({
        homeId: "default",
        threadId: "thr-1",
        turnId: "turn-2",
        state: "running",
        cursor: 4,
        events: [{ cursor: 4, type: "agent_delta", itemId: "a1", text: "Hi" }],
        pendingApprovals: [],
      }),
    );
    expect(poll.cursor).toBe(4);

    const models = decodeModelsList(
      jsonReply({
        homeId: "default",
        defaultModel: "gpt-5.4",
        models: [{ id: "gpt-5.4", displayName: "GPT-5.4", efforts: ["low", "high"] }],
      }),
    );
    expect(models.models[0]?.efforts).toEqual(["low", "high"]);

    const login = decodeAuthLoginState(
      jsonReply({
        loginId: "login-1",
        homeId: "default",
        mode: "device_code",
        state: "pending",
        verificationUrl: "https://auth.openai.com/device",
        userCode: "ABCD-1234",
      }),
    );
    expect(login.userCode).toBe("ABCD-1234");

    expect(
      decodeTurnStart(
        jsonReply({
          homeId: "default",
          threadId: "thr-1",
          turnId: "turn-2",
          cursor: 0,
          state: "running",
        }),
      ).turnId,
    ).toBe("turn-2");

    expect(
      decodeThreadManage(
        jsonReply({
          homeId: "default",
          threadId: "thr-1",
          action: "fork",
          newThreadId: "thr-2",
        }),
      ).newThreadId,
    ).toBe("thr-2");

    expect(
      decodeResetConsume(
        jsonReply({
          homeId: "default",
          creditId: "rc-1",
          code: "ok",
          windowsReset: ["primary"],
        }),
      ).windowsReset,
    ).toEqual(["primary"]);
  });

  it("throws on tool error or missing structured payload", () => {
    expect(() =>
      decodeOverview({
        content: [{ type: "text", text: "codex binary missing" }],
        isError: true,
      }),
    ).toThrow("codex binary missing");

    expect(() =>
      decodeOverview({
        content: [{ type: "text", text: "plain text" }],
        isError: false,
      }),
    ).toThrow("no structured content");
  });

  it("recognizes host confirmation cancellation", () => {
    const cancelled = new Error("User declined");
    cancelled.name = "ClientModuleConfirmationCancelled";
    expect(isConfirmationCancelled(cancelled)).toBe(true);
    expect(isConfirmationCancelled(new Error("other"))).toBe(false);
  });
});

describe("codex panel routing and formatting", () => {
  it("accepts workspace and encoded thread addresses and rejects foreign addresses", () => {
    expect(codexPanel.workspaceAddress).toBe(workspaceAddress);
    expect(codexPanel.keepMounted).toBe(true);
    expect(codexPanel.canOpen?.(workspaceAddress)).toBe(true);
    const deepLink = threadAddress("wsl:Ubuntu 24.04", "thr/abc");
    expect(codexPanel.canOpen?.(deepLink)).toBe(true);
    expect(parseCodexAddress(deepLink)).toEqual({
      kind: "thread",
      homeId: "wsl:Ubuntu 24.04",
      threadId: "thr/abc",
    });
    expect(codexPanel.canOpen?.("liyanlabs-resource://other/workspace")).toBe(false);
  });

  it("formats trilingual labels, tokens, and reset countdowns", () => {
    expect(labels("zh-CN").newThread).toBe("新建线程");
    expect(labels("ja").newThread).toBe("新規スレッド");
    expect(formatTokens(15400)).toBe("15.4k");
    expect(formatCountdown(undefined, 7260)).toBe("2h 1m");
  });
});
