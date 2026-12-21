export const capabilityKey = "codex";

export type CodexAuthMode = "chatgpt" | "api_key" | "none";
export type CodexHomeKind = "default" | "profile" | "wsl";
export type CodexThreadStatus = "idle" | "running" | "external_active" | "error";
export type CodexTurnState =
  | "idle"
  | "running"
  | "completed"
  | "failed"
  | "interrupted";
export type CodexLoginMode = "browser_pkce" | "device_code";
export type CodexLoginState = "pending" | "completed" | "failed" | "cancelled";
export type CodexApprovalKind =
  | "command"
  | "file_change"
  | "permissions"
  | "user_input";
export type CodexItemType =
  | "user_message"
  | "agent_message"
  | "reasoning"
  | "command"
  | "file_change"
  | "tool_call"
  | "plan"
  | "error";
export type CodexSandboxMode =
  | "read-only"
  | "workspace-write"
  | "danger-full-access";
export type CodexApprovalPolicy =
  | "untrusted"
  | "on-request"
  | "never";
export type CodexThreadManageAction = "rename" | "archive" | "unarchive" | "fork";

export interface CodexRuntimeStatus {
  available: boolean;
  version?: string;
  appServerSupported: boolean;
  error?: string;
}

export interface CodexHomeSummary {
  homeId: string;
  label: string;
  kind: CodexHomeKind;
  distro?: string;
  profiles: string[];
  defaultModel?: string;
  defaultProvider?: string;
  magpieDetected: boolean;
  authMode: CodexAuthMode;
  email?: string;
  planType?: string;
}

export interface CodexOverview {
  runtime: CodexRuntimeStatus;
  defaultHomeId: string;
  homes: CodexHomeSummary[];
}

export interface CodexRateWindow {
  usedPercent: number;
  windowMinutes: number;
  resetsAt?: string;
  resetAfterSeconds?: number;
}

export interface CodexRateLimits {
  primary?: CodexRateWindow;
  secondary?: CodexRateWindow;
  limitName?: string;
  planType?: string;
}

export interface CodexCredits {
  hasCredits: boolean;
  unlimited: boolean;
  overageLimitReached: boolean;
  balance?: string;
}

export interface CodexSpendControl {
  reached: boolean;
  source?: string;
  unit?: string;
  limit?: number;
  used?: number;
  remaining?: number;
  usedPercent?: number;
  remainingPercent?: number;
  resetsAt?: string;
}

export interface CodexModelUsageEntry {
  available: boolean;
  availableAt?: string;
  creditsWouldEnable?: boolean;
}

export interface CodexResetCreditItem {
  id: string;
  resetType: string;
  status: string;
  grantedAt?: string;
  expiresAt?: string;
}

export interface CodexResetCredits {
  availableCount: number;
  applicableAvailableCount?: number;
  credits: CodexResetCreditItem[];
}

export interface CodexDailyBucket {
  startDate: string;
  tokens: number;
}

export interface CodexProfileUsage {
  lifetimeTokens?: number;
  peakDailyTokens?: number;
  currentStreakDays?: number;
  longestStreakDays?: number;
  dailyBuckets?: CodexDailyBucket[];
}

export interface CodexLocalStats {
  totalThreads: number;
  totalTokens: number;
  activeThreads: number;
}

export interface CodexMagpieStatus {
  detected: boolean;
  gatewayConfigured: boolean;
  gatewayReachable: boolean;
  baseUrl?: string;
  quotaSyncedAt?: string;
}

export interface CodexAccountStatus {
  homeId: string;
  authMode: CodexAuthMode;
  email?: string;
  accountId?: string;
  planType?: string;
  workspaceName?: string;
  subscriptionActiveUntil?: string;
  codexHeld: boolean;
  holdReason?: string;
  ordinaryUsageAllowed?: boolean;
  rateLimits?: CodexRateLimits;
  credits?: CodexCredits;
  spendControl?: CodexSpendControl;
  modelUsage?: Record<string, CodexModelUsageEntry>;
  resetCredits?: CodexResetCredits;
  profileUsage?: CodexProfileUsage;
  localStats: CodexLocalStats;
  magpie?: CodexMagpieStatus;
  fetchedAt: string;
  warnings?: string[];
}

export interface CodexThreadSummary {
  id: string;
  title: string;
  preview: string;
  cwd: string;
  model?: string;
  modelProvider?: string;
  reasoningEffort?: string;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
  tokensUsed: number;
  source?: string;
  status: CodexThreadStatus;
  activeExternal: boolean;
  forkedFromId?: string;
}

export interface CodexThreadsList {
  homeId: string;
  threads: CodexThreadSummary[];
  nextCursor?: string;
  workspaces: string[];
  total?: number;
}

export interface CodexTokenUsage {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
}

export interface CodexThreadItem {
  id: string;
  type: CodexItemType;
  text?: string;
  summary?: string;
  command?: string;
  output?: string;
  exitCode?: number;
  status?: string;
  path?: string;
  diff?: string;
  toolName?: string;
  arguments?: unknown;
  result?: unknown;
}

export interface CodexThreadTurn {
  id: string;
  index: number;
  status: string;
  model?: string;
  startedAt?: string;
  completedAt?: string;
  items: CodexThreadItem[];
  usage?: CodexTokenUsage;
}

export interface CodexActiveTurn {
  turnId: string;
  state: CodexTurnState;
  cursor: number;
  startedAt?: string;
}

export interface CodexApprovalOption {
  label: string;
  description?: string;
}

export interface CodexApprovalQuestion {
  id: string;
  header?: string;
  question: string;
  options?: CodexApprovalOption[];
}

export interface CodexPendingApproval {
  approvalId: string;
  threadId: string;
  turnId?: string;
  kind: CodexApprovalKind;
  title: string;
  summary: string;
  command?: string;
  cwd?: string;
  paths?: string[];
  diff?: string;
  questions?: CodexApprovalQuestion[];
  createdAt: string;
}

export interface CodexThreadRead {
  homeId: string;
  thread: CodexThreadSummary;
  turns: CodexThreadTurn[];
  totalTurns: number;
  hasMore: boolean;
  activeTurn?: CodexActiveTurn;
  pendingApprovals: CodexPendingApproval[];
}

export interface CodexPollEvent {
  cursor: number;
  type: string;
  itemId?: string;
  text?: string;
  item?: CodexThreadItem;
  usage?: CodexTokenUsage;
  rateLimits?: CodexRateLimits;
  approval?: CodexPendingApproval;
  error?: string;
  timestamp?: string;
}

export interface CodexTurnPoll {
  homeId: string;
  threadId: string;
  turnId?: string;
  state: CodexTurnState;
  cursor: number;
  events: CodexPollEvent[];
  pendingApprovals: CodexPendingApproval[];
  truncated?: boolean;
}

export interface CodexModelInfo {
  id: string;
  displayName: string;
  description?: string;
  efforts: string[];
  defaultEffort?: string;
  provider?: string;
  isFreeOnPaid?: boolean;
}

export interface CodexModelsList {
  homeId: string;
  defaultModel?: string;
  defaultEffort?: string;
  models: CodexModelInfo[];
}

export interface CodexAuthLoginState {
  loginId: string;
  homeId: string;
  mode: CodexLoginMode;
  state: CodexLoginState;
  verificationUrl?: string;
  userCode?: string;
  email?: string;
  planType?: string;
  error?: string;
}

export interface CodexTurnStartResult {
  homeId: string;
  threadId: string;
  turnId: string;
  cursor: number;
  state: CodexTurnState;
}

export interface CodexThreadManageResult {
  homeId: string;
  threadId: string;
  action: CodexThreadManageAction;
  newThreadId?: string;
  title?: string;
  archived?: boolean;
}

export interface CodexResetConsumeResult {
  homeId: string;
  creditId: string;
  code: string;
  windowsReset: string[];
}

export interface OverviewSnapshot {
  overview: CodexOverview;
  receivedAt: number;
}

export interface AccountSnapshot {
  account: CodexAccountStatus;
  receivedAt: number;
}
