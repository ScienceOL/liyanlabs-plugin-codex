import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  ClientModuleToolCall,
  ClientModuleToolResult,
  CodexClientContext,
  ResourceProvider,
  ResourceSnapshot,
} from "../shared/hostTypes";
import { registerCodexResources } from "../shared/resources";
import { CodexSettingsView } from "./CodexSettingsView";
import { CodexWorkspaceView } from "./CodexWorkspaceView";
import { apply } from "./index";

function jsonResult(json: Record<string, unknown>): ClientModuleToolResult {
  return { content: [{ type: "json", json }], isError: false };
}

function createMockContext(
  onCall: (input: ClientModuleToolCall) => Promise<ClientModuleToolResult>,
  onAction: (input: ClientModuleToolCall) => Promise<ClientModuleToolResult>,
) {
  const controller = new AbortController();
  const providers = new Map<string, ResourceProvider>();
  const records = new Map<
    string,
    {
      snapshot: ResourceSnapshot<unknown>;
      listeners: Set<() => void>;
      abort?: AbortController;
    }
  >();

  function getRecord(address: string) {
    let record = records.get(address);
    if (!record) {
      record = {
        snapshot: { status: "loading", value: undefined, failure: undefined },
        listeners: new Set(),
      };
      records.set(address, record);
    }
    return record;
  }

  function startAddress(address: string) {
    const record = getRecord(address);
    if (record.abort) return;
    const protocol = new URL(address).hostname;
    const provider = providers.get(protocol);
    if (!provider) return;
    const runController = new AbortController();
    record.abort = runController;
    void (async () => {
      for await (const frame of provider.open(address, {
        signal: runController.signal,
      })) {
        if (runController.signal.aborted) break;
        record.snapshot = frame.ok
          ? { status: "live", value: frame.value, failure: undefined }
          : { status: "failed", value: record.snapshot.value, failure: frame.error };
        for (const listener of [...record.listeners]) listener();
      }
    })();
  }

  const ctx: CodexClientContext = {
    signal: controller.signal,
    effect: (factory) => {
      const cleanupFn = factory();
      return async () => {
        if (typeof cleanupFn === "function") await cleanupFn();
      };
    },
    resources: {
      register: (provider) => {
        providers.set(provider.protocol, provider);
        return async () => {
          providers.delete(provider.protocol);
        };
      },
      source: <Value,>(address: string) => {
        const record = getRecord(address);
        return {
          getSnapshot: () => record.snapshot as ResourceSnapshot<Value>,
          subscribe: (listener: () => void) => {
            record.listeners.add(listener);
            return () => record.listeners.delete(listener);
          },
        };
      },
      pin: (address, signal) => {
        startAddress(address);
        const release = () => {
          const record = records.get(address);
          record?.abort?.abort();
          if (record) record.abort = undefined;
        };
        signal.addEventListener("abort", release, { once: true });
        return release;
      },
    },
    tools: {
      call: async (input) => {
        expect("connectionId" in input).toBe(false);
        return onCall(input);
      },
      callAction: async (input) => {
        expect("connectionId" in input).toBe(false);
        return onAction(input);
      },
    },
  };

  registerCodexResources(ctx);
  return { ctx, dispose: () => controller.abort() };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("CodexWorkspaceView", () => {
  it("renders minimalist hub and thread view, collapses traces by default, handles approvals, polls turns, consumes reset credits, and polls login", async () => {
    let pollCount = 0;
    let loginChecks = 0;
    const actionsCalled: Array<{ toolName: string; args: Record<string, unknown> }> = [];

    const threadSummary = {
      id: "thr-1",
      title: "Fix build pipeline",
      preview: "Inspecting esbuild bundle",
      cwd: "/workspace/codex-plugin",
      model: "gpt-5.4",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-21T10:00:00Z",
      archived: false,
      tokensUsed: 12500,
      status: "running",
      activeExternal: false,
    };

    const { ctx, dispose } = createMockContext(
      async (input) => {
        switch (input.toolName) {
          case "codex.overview":
            return jsonResult({
              runtime: { available: true, version: "0.174.0", appServerSupported: true },
              defaultHomeId: "default",
              homes: [
                {
                  homeId: "default",
                  label: "Primary",
                  kind: "default",
                  profiles: ["fast"],
                  defaultModel: "gpt-5.4",
                  magpieDetected: true,
                  authMode: "chatgpt",
                  email: "dev@liyanlabs.com",
                  planType: "pro",
                },
              ],
            });
          case "codex.account.status":
            return jsonResult({
              homeId: "default",
              authMode: "chatgpt",
              email: "dev@liyanlabs.com",
              planType: "pro",
              subscriptionActiveUntil: "2027-02-01T00:00:00Z",
              codexHeld: false,
              rateLimits: {
                primary: { usedPercent: 35, windowMinutes: 300, resetAfterSeconds: 3600 },
                secondary: { usedPercent: 52, windowMinutes: 10080, resetAfterSeconds: 172800 },
              },
              credits: { hasCredits: true, unlimited: false, overageLimitReached: false, balance: "$20.00" },
              resetCredits: {
                availableCount: 1,
                credits: [{ id: "credit-9", resetType: "primary", status: "available" }],
              },
              localStats: { totalThreads: 4, totalTokens: 48000, activeThreads: 1 },
              magpie: { detected: true, gatewayConfigured: true, gatewayReachable: true, baseUrl: "http://127.0.0.1:3425" },
              fetchedAt: "2026-12-21T10:00:00Z",
            });
          case "codex.models.list":
            return jsonResult({
              homeId: "default",
              defaultModel: "gpt-5.4",
              models: [{ id: "gpt-5.4", displayName: "GPT-5.4", efforts: ["low", "medium", "high"] }],
            });
          case "codex.threads.list":
            return jsonResult({
              homeId: "default",
              threads: [threadSummary],
              workspaces: ["/workspace/codex-plugin"],
            });
          case "codex.thread.read":
            return jsonResult({
              homeId: "default",
              thread: threadSummary,
              turns: [
                {
                  id: "turn-1",
                  index: 0,
                  status: "running",
                  items: [
                    { id: "u-1", type: "user_message", text: "Run tests" },
                    { id: "c-1", type: "command", command: "npm test", output: "ok", exitCode: 0 },
                  ],
                },
              ],
              totalTurns: 1,
              hasMore: false,
              activeTurn: { turnId: "turn-1", state: "running", cursor: 1 },
              pendingApprovals: [
                {
                  approvalId: "apr-cmd",
                  threadId: "thr-1",
                  kind: "command",
                  title: "Allow npm run build",
                  summary: "Execute build command",
                  command: "npm run build",
                  createdAt: "2026-12-21T10:00:01Z",
                },
              ],
            });
          case "codex.turn.poll":
            pollCount += 1;
            return jsonResult({
              homeId: "default",
              threadId: "thr-1",
              turnId: "turn-1",
              state: "completed",
              cursor: 2,
              events: [
                { cursor: 2, type: "agent_delta", itemId: "msg-final", text: "All green!" },
                { cursor: 3, type: "turn_completed" },
              ],
              pendingApprovals: [],
            });
          case "codex.auth.login_status":
            loginChecks += 1;
            return jsonResult({
              loginId: "login-7",
              homeId: "default",
              mode: "device_code",
              state: "completed",
              email: "dev@liyanlabs.com",
            });
          default:
            throw new Error(`Unexpected read tool ${input.toolName}`);
        }
      },
      async (input) => {
        actionsCalled.push({ toolName: input.toolName, args: input.arguments });
        switch (input.toolName) {
          case "codex.approval.respond":
            return jsonResult({
              homeId: "default",
              threadId: "thr-1",
              approvalId: "apr-cmd",
              resolved: true,
              decision: input.arguments.decision,
            });
          case "codex.turn.steer":
            return jsonResult({
              homeId: "default",
              threadId: "thr-1",
              turnId: "turn-1",
              steered: true,
            });
          case "codex.turn.interrupt":
            return jsonResult({
              homeId: "default",
              threadId: "thr-1",
              turnId: "turn-1",
              interrupted: true,
            });
          case "codex.quota.reset_consume":
            return jsonResult({
              homeId: "default",
              creditId: "credit-9",
              code: "ok",
              windowsReset: ["primary"],
            });
          case "codex.auth.login_start":
            return jsonResult({
              loginId: "login-7",
              homeId: "default",
              mode: "device_code",
              state: "pending",
              verificationUrl: "https://auth.openai.com/device",
              userCode: "CODE-9999",
            });
          default:
            return jsonResult({});
        }
      },
    );

    render(<CodexWorkspaceView context={ctx} />);

    await waitFor(() => {
      expect(screen.getByText("Fix build pipeline")).toBeTruthy();
      expect(screen.getByText(/dev@liyanlabs\.com/)).toBeTruthy();
      expect(screen.getByText("35% used")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Consume" }));
    await waitFor(() => {
      expect(
        actionsCalled.some(
          (entry) =>
            entry.toolName === "codex.quota.reset_consume" &&
            entry.args.creditId === "credit-9",
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: "Trends" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in via Device Code" }),
    );
    await waitFor(() => {
      expect(screen.getByText("CODE-9999")).toBeTruthy();
    });

    await waitFor(
      () => {
        expect(loginChecks).toBeGreaterThanOrEqual(1);
        expect(screen.getByText("Signed in successfully.")).toBeTruthy();
      },
      { timeout: 3000 },
    );

    fireEvent.click(screen.getByText("Fix build pipeline"));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "All threads" })).toBeTruthy();
      expect(screen.getByText("Allow npm run build")).toBeTruthy();
    });

    const commandTrace = screen.getByRole("button", { name: /Command.*npm test/i });
    expect(commandTrace.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("$ npm test")).toBeNull();
    fireEvent.click(commandTrace);
    expect(commandTrace.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("$ npm test")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() => {
      expect(
        actionsCalled.some(
          (entry) =>
            entry.toolName === "codex.approval.respond" &&
            entry.args.decision === "accept",
        ),
      ).toBe(true);
    });

    const steerBox = screen.getByPlaceholderText(
      "Send steering guidance to the active turn…",
    );
    fireEvent.change(steerBox, { target: { value: "Skip slow tests" } });
    fireEvent.click(screen.getByRole("button", { name: "Steer" }));
    await waitFor(() => {
      expect(
        actionsCalled.some(
          (entry) =>
            entry.toolName === "codex.turn.steer" &&
            entry.args.prompt === "Skip slow tests",
        ),
      ).toBe(true);
    });

    await waitFor(
      () => {
        expect(screen.getByText("All green!")).toBeTruthy();
      },
      { timeout: 2500 },
    );
    const pollsAtCompletion = pollCount;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 650));
    });
    expect(pollCount).toBe(pollsAtCompletion);

    fireEvent.click(screen.getByRole("button", { name: "Usage" }));
    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "Usage" })).toBeTruthy();
      expect(screen.getByText("dev@liyanlabs.com")).toBeTruthy();
    });

    dispose();
  });

  it("supports Hub quick-dispatch startThread, user_input approvals, row menu management, archived filter, and silent cancellation", async () => {
    const actionsCalled: Array<{ toolName: string; args: Record<string, unknown> }> = [];
    const readQueries: Array<{ toolName: string; args: Record<string, unknown> }> = [];

    const existingThread = {
      id: "thr-existing",
      title: "Inspect gateway",
      preview: "Check magpie status",
      cwd: "/workspace/magpie",
      model: "gpt-5.4",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-21T10:00:00Z",
      archived: false,
      tokensUsed: 3200,
      status: "idle",
      activeExternal: false,
    };

    const { ctx, dispose } = createMockContext(
      async (input) => {
        readQueries.push({ toolName: input.toolName, args: input.arguments });
        switch (input.toolName) {
          case "codex.overview":
            return jsonResult({
              runtime: { available: true, version: "0.174.0", appServerSupported: true },
              defaultHomeId: "default",
              homes: [
                {
                  homeId: "default",
                  label: "Primary",
                  kind: "default",
                  profiles: ["work"],
                  defaultModel: "gpt-5.4",
                  magpieDetected: false,
                  authMode: "chatgpt",
                },
              ],
            });
          case "codex.account.status":
            return jsonResult({
              homeId: "default",
              authMode: "chatgpt",
              codexHeld: true,
              holdReason: "Manual billing check required",
              resetCredits: {
                availableCount: 1,
                credits: [{ id: "credit-cancel", resetType: "primary", status: "available" }],
              },
              localStats: { totalThreads: 1, totalTokens: 3200, activeThreads: 0 },
              fetchedAt: "2026-12-21T10:00:00Z",
            });
          case "codex.models.list":
            return jsonResult({
              homeId: "default",
              defaultModel: "gpt-5.4",
              models: [{ id: "gpt-5.4", displayName: "GPT-5.4", efforts: ["medium", "high"] }],
            });
          case "codex.threads.list":
            return jsonResult({
              homeId: "default",
              threads: [existingThread],
              workspaces: ["/workspace/magpie"],
            });
          case "codex.thread.read":
            return jsonResult({
              homeId: "default",
              thread: existingThread,
              turns: [
                {
                  id: "turn-old",
                  index: 0,
                  status: "completed",
                  items: [
                    { id: "msg-u", type: "user_message", text: "Need decision" },
                    { id: "fc-1", type: "file_change", path: "README.md", diff: "+docs" },
                  ],
                },
              ],
              totalTurns: 1,
              hasMore: false,
              pendingApprovals: [
                {
                  approvalId: "apr-input",
                  threadId: "thr-existing",
                  kind: "user_input",
                  title: "Choose target",
                  summary: "Pick deployment target",
                  questions: [
                    {
                      id: "env",
                      header: "Target",
                      question: "Which environment?",
                      options: [{ label: "staging" }, { label: "prod" }],
                    },
                  ],
                  createdAt: "2026-12-21T10:01:00Z",
                },
              ],
            });
          case "codex.turn.poll":
            return jsonResult({
              homeId: "default",
              threadId: String(input.arguments.threadId),
              state: "idle",
              cursor: 1,
              events: [],
              pendingApprovals: [],
            });
          default:
            return jsonResult({});
        }
      },
      async (input) => {
        actionsCalled.push({ toolName: input.toolName, args: input.arguments });
        if (input.toolName === "codex.quota.reset_consume") {
          const cancelled = new Error("Cancelled by user");
          cancelled.name = "ClientModuleConfirmationCancelled";
          throw cancelled;
        }
        if (input.toolName === "codex.thread.start") {
          return jsonResult({
            homeId: "default",
            threadId: "thr-started",
            turnId: "turn-started",
            cursor: 0,
            state: "running",
          });
        }
        if (input.toolName === "codex.thread.manage") {
          return jsonResult({
            homeId: "default",
            threadId: String(input.arguments.threadId),
            action: input.arguments.action,
            title: input.arguments.name,
          });
        }
        return jsonResult({ resolved: true, decision: "accept" });
      },
    );

    render(<CodexWorkspaceView context={ctx} />);

    await waitFor(() => {
      expect(screen.getByText("Manual billing check required")).toBeTruthy();
      expect(screen.getByText("Inspect gateway")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Consume" }));
    await waitFor(() => {
      expect(
        actionsCalled.some((entry) => entry.toolName === "codex.quota.reset_consume"),
      ).toBe(true);
    });
    expect(screen.queryByText("Cancelled by user")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    const renameInput = screen.getByPlaceholderText("New thread title");
    fireEvent.change(renameInput, { target: { value: "Gateway audit" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(
        actionsCalled.some(
          (entry) =>
            entry.toolName === "codex.thread.manage" &&
            entry.args.action === "rename" &&
            entry.args.name === "Gateway audit",
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByText("Inspect gateway"));
    await waitFor(() => {
      expect(screen.getByText("Which environment?")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "staging" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit answers" }));
    await waitFor(() => {
      expect(
        actionsCalled.some(
          (entry) =>
            entry.toolName === "codex.approval.respond" &&
            (entry.args.answers as Record<string, string>)?.env === "staging",
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: "All threads" }));
    await waitFor(() => {
      expect(screen.getByText("Inspect gateway")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Working directory" }));
    const cwdInput = screen.getByPlaceholderText(
      "Optional absolute path (defaults to workspace)",
    );
    fireEvent.change(cwdInput, { target: { value: "/workspace/new-app" } });
    const promptBox = screen.getByPlaceholderText(
      "Dispatch a task to Codex, or pick a thread below…",
    );
    fireEvent.change(promptBox, { target: { value: "Scaffold API" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(
        actionsCalled.some(
          (entry) =>
            entry.toolName === "codex.thread.start" &&
            entry.args.cwd === "/workspace/new-app" &&
            entry.args.prompt === "Scaffold API",
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: "All threads" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Archived" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Archived" }));
    await waitFor(() => {
      expect(
        readQueries.some(
          (entry) =>
            entry.toolName === "codex.threads.list" &&
            entry.args.archived === true,
        ),
      ).toBe(true);
    });

    dispose();
  });

  it("renders CodexSettingsView with runtime status and discovered homes without connectionId", async () => {
    const { ctx, dispose } = createMockContext(
      async (input) => {
        expect(input.toolName).toBe("codex.overview");
        return jsonResult({
          runtime: { available: true, version: "0.175.0", appServerSupported: true },
          defaultHomeId: "default",
          homes: [
            {
              homeId: "default",
              label: "Primary",
              kind: "default",
              profiles: [],
              defaultModel: "gpt-5.4",
              magpieDetected: true,
              authMode: "chatgpt",
              email: "dev@liyanlabs.com",
              planType: "pro",
            },
          ],
        });
      },
      async () => {
        throw new Error("settings page must not call write actions");
      },
    );

    render(<CodexSettingsView context={ctx} />);

    await waitFor(() => {
      expect(screen.getByText("v0.175.0")).toBeTruthy();
      expect(screen.getByText("app-server ready")).toBeTruthy();
      expect(screen.getByText("Primary")).toBeTruthy();
      expect(screen.getByText("dev@liyanlabs.com")).toBeTruthy();
    });

    dispose();
  });

  it("injects theme-aware scrollbar styling and cleans up on dispose", async () => {
    const cleanups: Array<() => void | Promise<void>> = [];
    const controller = new AbortController();
    const registeredPanels: string[] = [];
    let settingsRegistered = false;

    apply({
      signal: controller.signal,
      effect: (factory) => {
        const cleanupFn = factory();
        if (typeof cleanupFn === "function") cleanups.push(cleanupFn);
        return async () => {
          if (typeof cleanupFn === "function") await cleanupFn();
        };
      },
      resources: {
        register: () => async () => {},
        source: () => ({
          getSnapshot: () => ({
            status: "loading",
            value: undefined,
            failure: undefined,
          }),
          subscribe: () => () => {},
        }),
        pin: () => () => {},
      },
      tools: {
        call: async () => jsonResult({}),
        callAction: async () => jsonResult({}),
      },
      sidebarRightTabs: {
        register: (definition) => {
          registeredPanels.push(definition.id);
          return async () => {};
        },
      },
      settings: {
        register: () => {
          settingsRegistered = true;
          return async () => {};
        },
      },
    });

    expect(registeredPanels).toEqual(["codex"]);
    expect(settingsRegistered).toBe(true);

    const styleNode = document.head.querySelector('style[data-liyan-codex="true"]');
    expect(styleNode).toBeTruthy();
    const css = styleNode?.textContent ?? "";
    expect(css).toContain("color-scheme:light");
    expect(css).toContain("color-scheme:dark");
    expect(css).toContain("::-webkit-scrollbar{width:8px;height:8px}");
    expect(css).toContain("::-webkit-scrollbar-button{display:none;width:0;height:0}");
    expect(css).toContain("@supports not selector(::-webkit-scrollbar)");
    expect(css).toContain("overscroll-behavior:contain");

    for (const cleanupFn of cleanups) {
      await cleanupFn();
    }
    expect(document.head.querySelector('style[data-liyan-codex="true"]')).toBeNull();
  });


  it("renders markdown prose, groups long trace runs, and paginates earlier turns with tail offsets", async () => {
    const readCalls: Array<Record<string, unknown>> = [];
    const totalTurns = 25;
    const makeTurn = (index: number) => ({
      id: `turn-${index}`,
      index,
      status: "completed",
      items:
        index === 24
          ? [
              { id: `u-${index}`, type: "user_message", text: "请总结 **优化** 结果" },
              { id: `r1-${index}`, type: "reasoning", summary: "**Checking** rollout" },
              { id: `c1-${index}`, type: "command", command: "go test ./...", exitCode: 0, output: "ok" },
              { id: `c2-${index}`, type: "command", command: "npm test", exitCode: 0, output: "pass" },
              { id: `t1-${index}`, type: "tool_call", toolName: "read_file", arguments: { path: "README.md" }, result: "ok" },
              { id: `a-${index}`, type: "agent_message", text: "## 完成\n\n- 支持 `Markdown`\n- [文档](https://example.com)" },
            ]
          : [
              { id: `u-${index}`, type: "user_message", text: `User turn ${index}` },
              { id: `a-${index}`, type: "agent_message", text: `Assistant turn ${index}` },
            ],
    });

    const { ctx } = createMockContext(
      async (input) => {
        if (input.toolName === "codex.overview") {
          return jsonResult({
            runtime: { available: true, version: "0.174.0", appServerSupported: true },
            defaultHomeId: "default",
            homes: [{ homeId: "default", label: "Default", kind: "default", profiles: [], authMode: "chatgpt" }],
          });
        }
        if (input.toolName === "codex.account.status") {
          return jsonResult({
            homeId: "default",
            authMode: "chatgpt",
            codexHeld: false,
            localStats: { totalThreads: 1, totalTokens: 5000, activeThreads: 0 },
            fetchedAt: "2026-12-21T02:00:00Z",
          });
        }
        if (input.toolName === "codex.threads.list") {
          return jsonResult({
            homeId: "default",
            threads: [
              {
                id: "thr-paginated",
                title: "Long conversation",
                preview: "Long conversation",
                cwd: "/work/repo",
                model: "gpt-5.4",
                createdAt: "2026-12-21T00:00:00Z",
                updatedAt: "2026-12-21T02:00:00Z",
                archived: false,
                tokensUsed: 5000,
                status: "idle",
                activeExternal: false,
              },
            ],
            workspaces: ["/work/repo"],
            total: 1,
          });
        }
        if (input.toolName === "codex.models.list") {
          return jsonResult({ homeId: "default", models: [] });
        }
        if (input.toolName === "codex.thread.read") {
          readCalls.push(input.arguments ?? {});
          const turnOffset =
            typeof input.arguments?.turnOffset === "number"
              ? input.arguments.turnOffset
              : 0;
          const limit =
            typeof input.arguments?.limit === "number"
              ? input.arguments.limit
              : 20;
          const end = Math.max(0, totalTurns - turnOffset);
          const start = Math.max(0, end - limit);
          const turns = [];
          for (let i = start; i < end; i++) {
            turns.push(makeTurn(i));
          }
          return jsonResult({
            homeId: "default",
            thread: {
              id: "thr-paginated",
              title: "Long conversation",
              preview: "Long conversation",
              cwd: "/work/repo",
              model: "gpt-5.4",
              createdAt: "2026-12-21T00:00:00Z",
              updatedAt: "2026-12-21T02:00:00Z",
              archived: false,
              tokensUsed: 5000,
              status: "idle",
              activeExternal: false,
            },
            turns,
            totalTurns,
            hasMore: start > 0,
            pendingApprovals: [],
          });
        }
        return jsonResult({});
      },
      async () => jsonResult({}),
    );

    registerCodexResources(ctx);

    render(<CodexWorkspaceView context={ctx} />);

    fireEvent.click(await screen.findByRole("button", { name: /Long conversation/i }));
    expect(await screen.findByRole("heading", { name: "完成" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "文档" }).getAttribute("href")).toBe(
      "https://example.com",
    );

    const groupButton = screen.getByRole("button", { name: /4 steps/i });
    expect(groupButton.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(groupButton);
    expect(groupButton.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: /Command.*go test/i })).toBeTruthy();

    const loadEarlierBtn = screen.getByRole("button", {
      name: /Load earlier turns \(5 earlier\)/i,
    });
    fireEvent.click(loadEarlierBtn);
    expect(await screen.findByText("Assistant turn 0")).toBeTruthy();
    expect(readCalls[0]?.turnOffset).toBeUndefined();
    expect(readCalls[1]?.turnOffset).toBe(20);
    expect(readCalls[1]?.limit).toBe(5);
  });
});
