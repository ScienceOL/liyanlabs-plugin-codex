import type { ClientModuleToolResult } from "./hostTypes";
import type {
  CodexAccountStatus,
  CodexActiveTurn,
  CodexApprovalKind,
  CodexApprovalQuestion,
  CodexAuthLoginState,
  CodexAuthMode,
  CodexCredits,
  CodexHomeKind,
  CodexHomeSummary,
  CodexItemType,
  CodexLoginMode,
  CodexLoginState,
  CodexMagpieStatus,
  CodexModelInfo,
  CodexModelsList,
  CodexModelUsageEntry,
  CodexOverview,
  CodexPendingApproval,
  CodexPollEvent,
  CodexProfileUsage,
  CodexRateLimits,
  CodexRateWindow,
  CodexResetConsumeResult,
  CodexResetCredits,
  CodexSpendControl,
  CodexThreadItem,
  CodexThreadManageAction,
  CodexThreadManageResult,
  CodexThreadRead,
  CodexThreadsList,
  CodexThreadStatus,
  CodexThreadSummary,
  CodexThreadTurn,
  CodexTokenUsage,
  CodexTurnPoll,
  CodexTurnStartResult,
  CodexTurnState,
} from "./contractTypes";

export * from "./contractTypes";

type JsonRecord = Record<string, unknown>;

function recordOf(value: unknown, label: string): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Invalid codex ${label}`);
  }
  return value as JsonRecord;
}

function stringValue(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`Invalid codex ${label}`);
  }
  return value;
}

function optionalString(value: unknown): string | undefined {
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function timestampString(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) {
    const millis = value > 1e12 ? value : value * 1000;
    return new Date(millis).toISOString();
  }
  return "";
}

function optionalTimestamp(value: unknown): string | undefined {
  const normalized = timestampString(value);
  return normalized.length > 0 ? normalized : undefined;
}

function booleanValue(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function numberValue(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string");
}

function asAuthMode(value: unknown): CodexAuthMode {
  return value === "chatgpt" || value === "api_key" ? value : "none";
}

function asHomeKind(value: unknown): CodexHomeKind {
  return value === "profile" || value === "wsl" ? value : "default";
}

function asThreadStatus(value: unknown): CodexThreadStatus {
  if (
    value === "idle" ||
    value === "running" ||
    value === "external_active" ||
    value === "error"
  ) {
    return value;
  }
  return "idle";
}

function asTurnState(value: unknown): CodexTurnState {
  if (
    value === "idle" ||
    value === "running" ||
    value === "completed" ||
    value === "failed" ||
    value === "interrupted"
  ) {
    return value;
  }
  return "idle";
}

function asItemType(value: unknown): CodexItemType {
  switch (value) {
    case "user_message":
    case "agent_message":
    case "reasoning":
    case "command":
    case "file_change":
    case "tool_call":
    case "plan":
    case "error":
      return value;
    default:
      return "agent_message";
  }
}

function asApprovalKind(value: unknown): CodexApprovalKind {
  switch (value) {
    case "command":
    case "file_change":
    case "permissions":
    case "user_input":
      return value;
    default:
      return "command";
  }
}

function asLoginMode(value: unknown): CodexLoginMode {
  return value === "device_code" ? "device_code" : "browser_pkce";
}

function asLoginState(value: unknown): CodexLoginState {
  if (
    value === "pending" ||
    value === "completed" ||
    value === "failed" ||
    value === "cancelled"
  ) {
    return value;
  }
  return "failed";
}

export function toolValue(result: ClientModuleToolResult): JsonRecord {
  if (result.isError) {
    const textBlock = result.content.find((item) => item.type === "text");
    throw new Error(
      textBlock?.type === "text" && textBlock.text.trim()
        ? textBlock.text
        : "The Codex request failed",
    );
  }
  const jsonBlock = result.content.find((item) => item.type === "json");
  if (jsonBlock?.type === "json") {
    return recordOf(jsonBlock.json, "result");
  }
  const textBlock = result.content.find((item) => item.type === "text");
  if (textBlock?.type === "text") {
    try {
      return recordOf(JSON.parse(textBlock.text), "result");
    } catch {
      throw new Error("The Codex result has no structured content");
    }
  }
  throw new Error("The Codex result has no structured content");
}

function decodeHomeSummary(raw: unknown, index: number): CodexHomeSummary {
  const row = recordOf(raw, `home ${index}`);
  return {
    homeId: stringValue(row.homeId, `home ${index} homeId`),
    label: stringValue(row.label, `home ${index} label`),
    kind: asHomeKind(row.kind),
    distro: optionalString(row.distro),
    profiles: stringArray(row.profiles),
    defaultModel: optionalString(row.defaultModel),
    defaultProvider: optionalString(row.defaultProvider),
    magpieDetected: booleanValue(row.magpieDetected),
    authMode: asAuthMode(row.authMode),
    email: optionalString(row.email),
    planType: optionalString(row.planType),
  };
}

export function decodeOverview(result: ClientModuleToolResult): CodexOverview {
  const value = toolValue(result);
  const runtimeRow = recordOf(value.runtime, "runtime");
  const homesRaw = Array.isArray(value.homes) ? value.homes : [];
  return {
    runtime: {
      available: booleanValue(runtimeRow.available),
      version: optionalString(runtimeRow.version),
      appServerSupported: booleanValue(runtimeRow.appServerSupported),
      error: optionalString(runtimeRow.error),
    },
    defaultHomeId:
      typeof value.defaultHomeId === "string" ? value.defaultHomeId : "",
    homes: homesRaw.map(decodeHomeSummary),
  };
}

function decodeRateWindow(raw: unknown): CodexRateWindow | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  return {
    usedPercent: numberValue(row.usedPercent),
    windowMinutes: numberValue(row.windowMinutes),
    resetsAt: optionalTimestamp(row.resetsAt),
    resetAfterSeconds: optionalNumber(row.resetAfterSeconds),
  };
}

export function decodeRateLimits(raw: unknown): CodexRateLimits | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  return {
    primary: decodeRateWindow(row.primary),
    secondary: decodeRateWindow(row.secondary),
    limitName: optionalString(row.limitName),
    planType: optionalString(row.planType),
  };
}

function decodeCredits(raw: unknown): CodexCredits | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  return {
    hasCredits: booleanValue(row.hasCredits),
    unlimited: booleanValue(row.unlimited),
    overageLimitReached: booleanValue(row.overageLimitReached),
    balance: optionalString(row.balance),
  };
}

function decodeSpendControl(raw: unknown): CodexSpendControl | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  return {
    reached: booleanValue(row.reached),
    source: optionalString(row.source),
    unit: optionalString(row.unit),
    limit: optionalNumber(row.limit),
    used: optionalNumber(row.used),
    remaining: optionalNumber(row.remaining),
    usedPercent: optionalNumber(row.usedPercent),
    remainingPercent: optionalNumber(row.remainingPercent),
    resetsAt: optionalTimestamp(row.resetsAt),
  };
}

function decodeModelUsage(
  raw: unknown,
): Record<string, CodexModelUsageEntry> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const entries: Record<string, CodexModelUsageEntry> = {};
  for (const [modelKey, rawEntry] of Object.entries(raw as JsonRecord)) {
    if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
      continue;
    }
    const row = rawEntry as JsonRecord;
    entries[modelKey] = {
      available: booleanValue(row.available),
      availableAt: optionalTimestamp(row.availableAt),
      creditsWouldEnable:
        typeof row.creditsWouldEnable === "boolean"
          ? row.creditsWouldEnable
          : undefined,
    };
  }
  return entries;
}

function decodeResetCredits(raw: unknown): CodexResetCredits | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  const creditsRaw = Array.isArray(row.credits) ? row.credits : [];
  return {
    availableCount: numberValue(row.availableCount),
    applicableAvailableCount: optionalNumber(row.applicableAvailableCount),
    credits: creditsRaw
      .filter(
        (entry): entry is JsonRecord =>
          typeof entry === "object" && entry !== null && !Array.isArray(entry),
      )
      .map((entry) => ({
        id: typeof entry.id === "string" ? entry.id : "",
        resetType: typeof entry.resetType === "string" ? entry.resetType : "",
        status: typeof entry.status === "string" ? entry.status : "",
        grantedAt: optionalTimestamp(entry.grantedAt),
        expiresAt: optionalTimestamp(entry.expiresAt),
      }))
      .filter((entry) => entry.id.length > 0),
  };
}

function decodeProfileUsage(raw: unknown): CodexProfileUsage | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  const bucketsRaw = Array.isArray(row.dailyBuckets) ? row.dailyBuckets : [];
  return {
    lifetimeTokens: optionalNumber(row.lifetimeTokens),
    peakDailyTokens: optionalNumber(row.peakDailyTokens),
    currentStreakDays: optionalNumber(row.currentStreakDays),
    longestStreakDays: optionalNumber(row.longestStreakDays),
    dailyBuckets: bucketsRaw
      .filter(
        (entry): entry is JsonRecord =>
          typeof entry === "object" && entry !== null && !Array.isArray(entry),
      )
      .map((entry) => ({
        startDate: typeof entry.startDate === "string" ? entry.startDate : "",
        tokens: numberValue(entry.tokens),
      }))
      .filter((entry) => entry.startDate.length > 0),
  };
}

function decodeMagpieStatus(raw: unknown): CodexMagpieStatus | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  return {
    detected: booleanValue(row.detected),
    gatewayConfigured: booleanValue(row.gatewayConfigured),
    gatewayReachable: booleanValue(row.gatewayReachable),
    baseUrl: optionalString(row.baseUrl),
    quotaSyncedAt: optionalTimestamp(row.quotaSyncedAt),
  };
}

export function decodeAccountStatus(
  result: ClientModuleToolResult,
): CodexAccountStatus {
  const value = toolValue(result);
  const localRow =
    value.localStats &&
    typeof value.localStats === "object" &&
    !Array.isArray(value.localStats)
      ? (value.localStats as JsonRecord)
      : {};
  return {
    homeId: stringValue(value.homeId, "account homeId"),
    authMode: asAuthMode(value.authMode),
    email: optionalString(value.email),
    accountId: optionalString(value.accountId),
    planType: optionalString(value.planType),
    workspaceName: optionalString(value.workspaceName),
    subscriptionActiveUntil: optionalTimestamp(value.subscriptionActiveUntil),
    codexHeld: booleanValue(value.codexHeld),
    holdReason: optionalString(value.holdReason),
    ordinaryUsageAllowed:
      typeof value.ordinaryUsageAllowed === "boolean"
        ? value.ordinaryUsageAllowed
        : undefined,
    rateLimits: decodeRateLimits(value.rateLimits),
    credits: decodeCredits(value.credits),
    spendControl: decodeSpendControl(value.spendControl),
    modelUsage: decodeModelUsage(value.modelUsage),
    resetCredits: decodeResetCredits(value.resetCredits),
    profileUsage: decodeProfileUsage(value.profileUsage),
    localStats: {
      totalThreads: numberValue(localRow.totalThreads),
      totalTokens: numberValue(localRow.totalTokens),
      activeThreads: numberValue(localRow.activeThreads),
    },
    magpie: decodeMagpieStatus(value.magpie),
    fetchedAt: timestampString(value.fetchedAt) || new Date().toISOString(),
    warnings: stringArray(value.warnings),
  };
}

function decodeThreadSummary(raw: unknown, label: string): CodexThreadSummary {
  const row = recordOf(raw, label);
  return {
    id: stringValue(row.id, `${label} id`),
    title: typeof row.title === "string" ? row.title : "",
    preview: typeof row.preview === "string" ? row.preview : "",
    cwd: typeof row.cwd === "string" ? row.cwd : "",
    model: optionalString(row.model),
    modelProvider: optionalString(row.modelProvider),
    reasoningEffort: optionalString(row.reasoningEffort),
    createdAt: timestampString(row.createdAt),
    updatedAt: timestampString(row.updatedAt),
    archived: booleanValue(row.archived),
    tokensUsed: numberValue(row.tokensUsed),
    source: optionalString(row.source),
    status: asThreadStatus(row.status),
    activeExternal: booleanValue(row.activeExternal),
    forkedFromId: optionalString(row.forkedFromId),
  };
}

export function decodeThreadsList(
  result: ClientModuleToolResult,
): CodexThreadsList {
  const value = toolValue(result);
  const threadsRaw = Array.isArray(value.threads) ? value.threads : [];
  return {
    homeId: stringValue(value.homeId, "threads homeId"),
    threads: threadsRaw.map((entry, index) =>
      decodeThreadSummary(entry, `thread ${index}`),
    ),
    nextCursor: optionalString(value.nextCursor),
    workspaces: stringArray(value.workspaces),
    total: optionalNumber(value.total),
  };
}

function decodeUsage(raw: unknown): CodexTokenUsage | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  return {
    inputTokens: numberValue(row.inputTokens),
    cachedInputTokens: numberValue(row.cachedInputTokens),
    outputTokens: numberValue(row.outputTokens),
    reasoningTokens: numberValue(row.reasoningTokens),
    totalTokens: numberValue(row.totalTokens),
  };
}

function decodeItem(raw: unknown, index: number): CodexThreadItem {
  const row = recordOf(raw, `item ${index}`);
  return {
    id:
      typeof row.id === "string" && row.id.length > 0
        ? row.id
        : `item-${index}`,
    type: asItemType(row.type),
    text: typeof row.text === "string" ? row.text : undefined,
    summary: typeof row.summary === "string" ? row.summary : undefined,
    command: typeof row.command === "string" ? row.command : undefined,
    output: typeof row.output === "string" ? row.output : undefined,
    exitCode: optionalNumber(row.exitCode),
    status: optionalString(row.status),
    path: optionalString(row.path),
    diff: typeof row.diff === "string" ? row.diff : undefined,
    toolName: optionalString(row.toolName),
    arguments: row.arguments,
    result: row.result,
  };
}

function decodeTurn(raw: unknown, index: number): CodexThreadTurn {
  const row = recordOf(raw, `turn ${index}`);
  const itemsRaw = Array.isArray(row.items) ? row.items : [];
  return {
    id:
      typeof row.id === "string" && row.id.length > 0
        ? row.id
        : `turn-${index}`,
    index: numberValue(row.index, index),
    status: typeof row.status === "string" ? row.status : "completed",
    model: optionalString(row.model),
    startedAt: optionalTimestamp(row.startedAt),
    completedAt: optionalTimestamp(row.completedAt),
    items: itemsRaw.map(decodeItem),
    usage: decodeUsage(row.usage),
  };
}

function decodeQuestions(raw: unknown): CodexApprovalQuestion[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter(
      (entry): entry is JsonRecord =>
        typeof entry === "object" && entry !== null && !Array.isArray(entry),
    )
    .map((entry, index) => ({
      id:
        typeof entry.id === "string" && entry.id.length > 0
          ? entry.id
          : `question-${index}`,
      header: optionalString(entry.header),
      question: typeof entry.question === "string" ? entry.question : "",
      options: Array.isArray(entry.options)
        ? entry.options
            .filter(
              (opt): opt is JsonRecord =>
                typeof opt === "object" && opt !== null && !Array.isArray(opt),
            )
            .map((opt) => ({
              label: typeof opt.label === "string" ? opt.label : "",
              description: optionalString(opt.description),
            }))
            .filter((opt) => opt.label.length > 0)
        : undefined,
    }));
}

function decodeApproval(raw: unknown, index: number): CodexPendingApproval {
  const row = recordOf(raw, `approval ${index}`);
  return {
    approvalId: stringValue(row.approvalId, `approval ${index} approvalId`),
    threadId: typeof row.threadId === "string" ? row.threadId : "",
    turnId: optionalString(row.turnId),
    kind: asApprovalKind(row.kind),
    title: typeof row.title === "string" ? row.title : "",
    summary: typeof row.summary === "string" ? row.summary : "",
    command: optionalString(row.command),
    cwd: optionalString(row.cwd),
    paths: Array.isArray(row.paths) ? stringArray(row.paths) : undefined,
    diff: typeof row.diff === "string" ? row.diff : undefined,
    questions: decodeQuestions(row.questions),
    createdAt: timestampString(row.createdAt),
  };
}

function decodeActiveTurn(raw: unknown): CodexActiveTurn | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as JsonRecord;
  if (typeof row.turnId !== "string" || !row.turnId) return undefined;
  return {
    turnId: row.turnId,
    state: asTurnState(row.state),
    cursor: numberValue(row.cursor),
    startedAt: optionalTimestamp(row.startedAt),
  };
}

export function decodeThreadRead(
  result: ClientModuleToolResult,
): CodexThreadRead {
  const value = toolValue(result);
  const turnsRaw = Array.isArray(value.turns) ? value.turns : [];
  const approvalsRaw = Array.isArray(value.pendingApprovals)
    ? value.pendingApprovals
    : [];
  return {
    homeId: stringValue(value.homeId, "thread read homeId"),
    thread: decodeThreadSummary(value.thread, "thread"),
    turns: turnsRaw.map(decodeTurn),
    totalTurns: numberValue(value.totalTurns, turnsRaw.length),
    hasMore: booleanValue(value.hasMore),
    activeTurn: decodeActiveTurn(value.activeTurn),
    pendingApprovals: approvalsRaw.map(decodeApproval),
  };
}

function decodePollEvent(raw: unknown, index: number): CodexPollEvent {
  const row = recordOf(raw, `poll event ${index}`);
  return {
    cursor: numberValue(row.cursor),
    type: stringValue(row.type, `poll event ${index} type`),
    itemId: optionalString(row.itemId),
    text: typeof row.text === "string" ? row.text : undefined,
    item:
      row.item && typeof row.item === "object" && !Array.isArray(row.item)
        ? decodeItem(row.item, index)
        : undefined,
    usage: decodeUsage(row.usage),
    rateLimits: decodeRateLimits(row.rateLimits),
    approval:
      row.approval &&
      typeof row.approval === "object" &&
      !Array.isArray(row.approval)
        ? decodeApproval(row.approval, index)
        : undefined,
    error: optionalString(row.error),
    timestamp: optionalTimestamp(row.timestamp),
  };
}

export function decodeTurnPoll(result: ClientModuleToolResult): CodexTurnPoll {
  const value = toolValue(result);
  const eventsRaw = Array.isArray(value.events) ? value.events : [];
  const approvalsRaw = Array.isArray(value.pendingApprovals)
    ? value.pendingApprovals
    : [];
  return {
    homeId: stringValue(value.homeId, "poll homeId"),
    threadId: stringValue(value.threadId, "poll threadId"),
    turnId: optionalString(value.turnId),
    state: asTurnState(value.state),
    cursor: numberValue(value.cursor),
    events: eventsRaw.map(decodePollEvent),
    pendingApprovals: approvalsRaw.map(decodeApproval),
    truncated: typeof value.truncated === "boolean" ? value.truncated : undefined,
  };
}

export function decodeModelsList(
  result: ClientModuleToolResult,
): CodexModelsList {
  const value = toolValue(result);
  const modelsRaw = Array.isArray(value.models) ? value.models : [];
  return {
    homeId: stringValue(value.homeId, "models homeId"),
    defaultModel: optionalString(value.defaultModel),
    defaultEffort: optionalString(value.defaultEffort),
    models: modelsRaw
      .filter(
        (entry): entry is JsonRecord =>
          typeof entry === "object" && entry !== null && !Array.isArray(entry),
      )
      .map(
        (entry): CodexModelInfo => ({
          id: typeof entry.id === "string" ? entry.id : "",
          displayName:
            typeof entry.displayName === "string"
              ? entry.displayName
              : typeof entry.id === "string"
                ? entry.id
                : "",
          description: optionalString(entry.description),
          efforts: stringArray(entry.efforts),
          defaultEffort: optionalString(entry.defaultEffort),
          provider: optionalString(entry.provider),
          isFreeOnPaid:
            typeof entry.isFreeOnPaid === "boolean"
              ? entry.isFreeOnPaid
              : undefined,
        }),
      )
      .filter((entry) => entry.id.length > 0),
  };
}

export function decodeAuthLoginState(
  result: ClientModuleToolResult,
): CodexAuthLoginState {
  const value = toolValue(result);
  return {
    loginId: stringValue(value.loginId, "loginId"),
    homeId: typeof value.homeId === "string" ? value.homeId : "",
    mode: asLoginMode(value.mode),
    state: asLoginState(value.state),
    verificationUrl: optionalString(value.verificationUrl),
    userCode: optionalString(value.userCode),
    email: optionalString(value.email),
    planType: optionalString(value.planType),
    error: optionalString(value.error),
  };
}

export function decodeTurnStart(
  result: ClientModuleToolResult,
): CodexTurnStartResult {
  const value = toolValue(result);
  return {
    homeId: stringValue(value.homeId, "turn start homeId"),
    threadId: stringValue(value.threadId, "turn start threadId"),
    turnId: stringValue(value.turnId, "turn start turnId"),
    cursor: numberValue(value.cursor),
    state: asTurnState(value.state),
  };
}

export function decodeThreadManage(
  result: ClientModuleToolResult,
): CodexThreadManageResult {
  const value = toolValue(result);
  const action = value.action;
  if (
    action !== "rename" &&
    action !== "archive" &&
    action !== "unarchive" &&
    action !== "fork"
  ) {
    throw new Error("Invalid codex thread manage action");
  }
  return {
    homeId: stringValue(value.homeId, "thread manage homeId"),
    threadId: stringValue(value.threadId, "thread manage threadId"),
    action: action as CodexThreadManageAction,
    newThreadId: optionalString(value.newThreadId),
    title: optionalString(value.title),
    archived: typeof value.archived === "boolean" ? value.archived : undefined,
  };
}

export function decodeResetConsume(
  result: ClientModuleToolResult,
): CodexResetConsumeResult {
  const value = toolValue(result);
  return {
    homeId: stringValue(value.homeId, "reset consume homeId"),
    creditId: stringValue(value.creditId, "reset consume creditId"),
    code: typeof value.code === "string" ? value.code : "",
    windowsReset: stringArray(value.windowsReset),
  };
}
