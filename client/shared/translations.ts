import type {
  CodexAccountStatus,
  CodexApprovalPolicy,
  CodexAuthMode,
  CodexHomeKind,
  CodexSandboxMode,
  CodexThreadStatus,
} from "./contractTypes";

const en = {
  title: "Codex",
  subtitle: "Local Codex CLI workspace, threads, approvals, and usage",
  home: "Codex Home",
  chooseHome: "Select home",
  newThread: "New Thread",
  usage: "Usage",
  refresh: "Refresh",
  refreshing: "Refreshing",
  refreshed: "Updated",
  retry: "Retry",
  unavailable:
    "Selected device is offline or unavailable. Bring it online and refresh.",
  overviewFailed: "Could not reach the local Codex runtime on this device.",
  runtimeMissing: "Codex CLI is not available on this device.",
  runtimeNoAppServer:
    "Installed Codex CLI does not support app-server streaming.",
  settingsTitle: "Local Codex Runtime",
  settingsSubtitle:
    "Connects directly to the selected online device's local Codex CLI and $CODEX_HOME profiles — no separate service connection required.",
  settingsRuntimeSection: "Codex CLI Status",
  settingsRuntimeReady: "Available",
  settingsRuntimeUnavailable: "Not found",
  settingsAppServerReady: "app-server ready",
  settingsAppServerMissing: "app-server unavailable",
  settingsHomesSection: "Discovered Codex Homes",
  settingsHomesEmpty:
    "No local Codex homes found yet. Run `codex login` or open the Codex tab on this device.",
  settingsDefaultBadge: "Default",
  settingsChecking: "Checking local Codex runtime…",
  settingsInstallHint:
    "Install Codex CLI (`npm i -g @openai/codex`) or Codex Desktop on the selected device, then click Refresh.",
  tabsThreads: "Threads",
  tabsChat: "Chat",
  tabsUsage: "Usage",
  searchPlaceholder: "Search threads…",
  activeThreads: "Active",
  archivedThreads: "Archived",
  allWorkspaces: "All workspaces",
  noThreads: "No threads found in this Codex home.",
  loadMore: "Load more",
  loadEarlier: "Load earlier turns",
  earlierTurnsSuffix: "earlier",
  emptyThreadHistory: "No messages recorded in this conversation yet.",
  stepsGroupLabel: "steps",
  commandsCountLabel: "commands",
  filesCountLabel: "file changes",
  toolsCountLabel: "tool calls",
  reasoningCountLabel: "thoughts",
  plansCountLabel: "plans",
  loadingThreads: "Loading threads…",
  loadingThread: "Loading conversation…",
  loadingUsage: "Loading account & usage…",
  tokensLabel: "tokens",
  untitledThread: "Untitled thread",
  statusIdle: "Idle",
  statusRunning: "Running",
  statusExternalActive: "Active externally",
  statusError: "Error",
  externalActiveNotice:
    "This thread is currently active in another local Codex session. Refresh to sync its latest output.",
  rename: "Rename",
  renamePlaceholder: "New thread title",
  save: "Save",
  cancel: "Cancel",
  archive: "Archive",
  unarchive: "Unarchive",
  fork: "Fork",
  deleteAction: "Delete",
  emptyConversationTitle: "Start a new Codex thread",
  emptyConversationHint:
    "Choose a working directory and model settings below, then send your prompt.",
  workspaceDir: "Working directory",
  workspaceDirPlaceholder: "Optional absolute path (defaults to workspace)",
  modelLabel: "Model",
  effortLabel: "Effort",
  sandboxLabel: "Sandbox",
  approvalPolicyLabel: "Approvals",
  profileLabel: "Profile",
  defaultOption: "Default",
  promptPlaceholder: "Ask Codex to inspect, edit, or run commands…",
  steerPlaceholder: "Send steering guidance to the active turn…",
  send: "Send",
  sending: "Sending…",
  steer: "Steer",
  interrupt: "Interrupt",
  reasoningTitle: "Reasoning",
  commandTitle: "Command",
  fileChangeTitle: "File change",
  toolCallTitle: "Tool call",
  planTitle: "Plan",
  errorTitle: "Error",
  exitCodeLabel: "Exit",
  approvalRequired: "Approval required",
  approvalCommand: "Command execution",
  approvalFileChange: "File modification",
  approvalPermissions: "Permission request",
  approvalUserInput: "Input requested",
  accept: "Accept",
  acceptForSession: "Accept for session",
  decline: "Decline",
  submitAnswers: "Submit answers",
  answerPlaceholder: "Type your answer…",
  accountSection: "Account & Subscription",
  authChatGPT: "ChatGPT",
  authApiKey: "API Key",
  authNone: "Signed out",
  homeKindDefault: "Default",
  homeKindProfile: "Profile",
  homeKindWsl: "WSL",
  planLabel: "Plan",
  activeUntil: "Active until",
  heldBanner: "Codex usage is currently restricted on this account.",
  rateLimitsSection: "Rate Limits",
  windowPrimary: "5-hour window",
  windowSecondary: "7-day window",
  windowSuffix: "window",
  usedSuffix: "used",
  resetsIn: "Resets in",
  creditsSection: "Credits & Spend Control",
  unlimitedCredits: "Unlimited",
  overageReached: "Overage limit reached",
  spendReached: "Spend control limit reached",
  balanceLabel: "Balance",
  modelAvailabilitySection: "Model Availability",
  modelAvailable: "Available",
  modelLimited: "Limited",
  resetCreditsSection: "Rate-Limit Reset Credits",
  resetCreditsAvailable: "available",
  consumeCredit: "Consume",
  consuming: "Consuming…",
  noResetCredits: "No reset credits available.",
  statsSection: "Usage Statistics",
  lifetimeTokens: "Lifetime tokens",
  peakDaily: "Peak daily",
  streakDays: "Streak",
  localThreads: "Local threads",
  localTokens: "Local tokens",
  dailyUsageTitle: "Recent daily tokens",
  magpieSection: "Magpie Gateway",
  magpieReachable: "Gateway reachable",
  magpieConfigured: "Gateway configured",
  magpieDetected: "Detected locally",
  signInSection: "Authentication",
  signInBrowser: "Sign in via Browser (PKCE)",
  signInDevice: "Sign in via Device Code",
  cancelSignIn: "Cancel sign-in",
  loginPending: "Waiting for authorization…",
  loginCompleted: "Signed in successfully.",
  loginFailed: "Sign-in failed.",
  loginCancelled: "Sign-in cancelled.",
  openVerification: "Open verification page",
  deviceCodeLabel: "Verification code",
  copyCode: "Copy code",
  copied: "Copied",
  sandboxReadOnly: "Read-only",
  sandboxWorkspaceWrite: "Workspace write",
  sandboxFullAccess: "Full access",
  policyUntrusted: "Untrusted",
  policyOnRequest: "On request",
  policyNever: "Never",
  updatedAt: "Updated",
  actionFailed: "Action failed.",
  allThreads: "All threads",
  recentThreads: "Recent",
  switchThread: "Switch thread",
  usageTrends: "Trends",
  hideTrends: "Hide",
  moreActions: "More actions",
  composerOptions: "Run options",
  pendingApproval: "Needs approval",
  hubPromptPlaceholder: "Dispatch a task to Codex, or pick a thread below…",
  threadPromptPlaceholder: "Message Codex to inspect, edit, or run commands…",
  workspacePicker: "Directory",
  defaultWorkspace: "Default dir",
  recent14Days: "Last 14 days",
  justNow: "Just now",
  minutesAgoSuffix: "m ago",
  hoursAgoSuffix: "h ago",
  yesterday: "Yesterday",
  daysAgoSuffix: "d ago",
  resetsInPrefix: "Resets in ",
  resetsInSuffix: "",
};

const zh: typeof en = {
  title: "Codex",
  subtitle: "本地 Codex CLI 工作台：会话线程、审批交互与用量配额",
  home: "Codex 目录",
  chooseHome: "选择配置目录",
  newThread: "新建线程",
  usage: "用量配额",
  refresh: "刷新",
  refreshing: "刷新中",
  refreshed: "已刷新",
  retry: "重试",
  unavailable: "所选设备离线或不可用，请待设备上线后刷新。",
  overviewFailed: "无法连接当前设备上的本地 Codex 运行时。",
  runtimeMissing: "当前设备未检测到可用的 Codex CLI。",
  runtimeNoAppServer: "当前 Codex CLI 版本不支持 app-server 流式协议。",
  settingsTitle: "本地 Codex 运行时",
  settingsSubtitle:
    "直接连接所选在线设备的本地 Codex CLI 与 $CODEX_HOME 目录，无需额外配置服务商连接。",
  settingsRuntimeSection: "Codex CLI 状态",
  settingsRuntimeReady: "可用",
  settingsRuntimeUnavailable: "未检测到",
  settingsAppServerReady: "支持 app-server",
  settingsAppServerMissing: "不支持 app-server",
  settingsHomesSection: "已发现的 Codex 目录",
  settingsHomesEmpty:
    "暂未发现本地 Codex 配置目录。请在该设备上运行 `codex login` 或打开 Codex 标签页。",
  settingsDefaultBadge: "默认",
  settingsChecking: "正在检测本地 Codex 运行时…",
  settingsInstallHint:
    "请在所选设备上安装 Codex CLI（`npm i -g @openai/codex`）或 Codex Desktop，然后点击刷新。",
  tabsThreads: "线程",
  tabsChat: "对话",
  tabsUsage: "用量",
  searchPlaceholder: "搜索线程…",
  activeThreads: "进行中",
  archivedThreads: "已归档",
  allWorkspaces: "全部工作目录",
  noThreads: "该 Codex 目录下暂无线程记录。",
  loadMore: "加载更多",
  loadEarlier: "加载更早轮次",
  earlierTurnsSuffix: "轮更早记录",
  emptyThreadHistory: "这段对话中还没有可显示的消息。",
  stepsGroupLabel: "个执行步骤",
  commandsCountLabel: "条命令",
  filesCountLabel: "处文件修改",
  toolsCountLabel: "次工具调用",
  reasoningCountLabel: "段思考",
  plansCountLabel: "项计划",
  loadingThreads: "正在加载线程列表…",
  loadingThread: "正在加载会话内容…",
  loadingUsage: "正在加载账号与用量信息…",
  tokensLabel: "Tokens",
  untitledThread: "未命名线程",
  statusIdle: "空闲",
  statusRunning: "运行中",
  statusExternalActive: "外部会话活跃",
  statusError: "异常",
  externalActiveNotice:
    "该线程正在其他本地 Codex 进程中运行，点击刷新可同步最新输出。",
  rename: "重命名",
  renamePlaceholder: "输入新标题",
  save: "保存",
  cancel: "取消",
  archive: "归档",
  unarchive: "取消归档",
  fork: "分叉",
  deleteAction: "删除",
  emptyConversationTitle: "开始新的 Codex 线程",
  emptyConversationHint: "在下方选择工作目录与模型参数，输入指令即可启动。",
  workspaceDir: "工作目录",
  workspaceDirPlaceholder: "可选绝对路径（默认沿用当前工作区）",
  modelLabel: "模型",
  effortLabel: "推理强度",
  sandboxLabel: "沙箱模式",
  approvalPolicyLabel: "审批策略",
  profileLabel: "配置文件",
  defaultOption: "默认",
  promptPlaceholder: "让 Codex 检索代码、修改文件或执行命令…",
  steerPlaceholder: "向运行中的轮次发送引导指令…",
  send: "发送",
  sending: "发送中…",
  steer: "引导",
  interrupt: "中断",
  reasoningTitle: "推理摘要",
  commandTitle: "命令执行",
  fileChangeTitle: "文件变更",
  toolCallTitle: "工具调用",
  planTitle: "执行计划",
  errorTitle: "错误",
  exitCodeLabel: "退出码",
  approvalRequired: "需要确认",
  approvalCommand: "命令执行审批",
  approvalFileChange: "文件修改审批",
  approvalPermissions: "权限申请审批",
  approvalUserInput: "等待用户输入",
  accept: "批准",
  acceptForSession: "本会话均批准",
  decline: "拒绝",
  submitAnswers: "提交回答",
  answerPlaceholder: "请输入回答…",
  accountSection: "账号与订阅",
  authChatGPT: "ChatGPT",
  authApiKey: "API Key",
  authNone: "未登录",
  homeKindDefault: "默认",
  homeKindProfile: "配置",
  homeKindWsl: "WSL",
  planLabel: "订阅方案",
  activeUntil: "有效期至",
  heldBanner: "当前账号的 Codex 使用权限处于受限状态。",
  rateLimitsSection: "速率配额",
  windowPrimary: "5 小时窗口",
  windowSecondary: "7 天窗口",
  windowSuffix: "窗口",
  usedSuffix: "已用",
  resetsIn: "重置倒计时",
  creditsSection: "额度与消费控制",
  unlimitedCredits: "无上限",
  overageReached: "已达超额上限",
  spendReached: "已触发消费限额",
  balanceLabel: "余额",
  modelAvailabilitySection: "模型可用性",
  modelAvailable: "可用",
  modelLimited: "受限",
  resetCreditsSection: "配额重置券",
  resetCreditsAvailable: "张可用",
  consumeCredit: "使用重置券",
  consuming: "提交中…",
  noResetCredits: "暂无可用配额重置券。",
  statsSection: "用量统计",
  lifetimeTokens: "累计 Tokens",
  peakDaily: "单日峰值",
  streakDays: "连续天数",
  localThreads: "本地线程数",
  localTokens: "本地 Tokens",
  dailyUsageTitle: "近期每日用量",
  magpieSection: "Magpie 网关",
  magpieReachable: "网关可达",
  magpieConfigured: "已配置网关",
  magpieDetected: "本地已检测到",
  signInSection: "账号登录",
  signInBrowser: "浏览器登录（PKCE）",
  signInDevice: "设备码登录",
  cancelSignIn: "取消登录",
  loginPending: "等待授权完成…",
  loginCompleted: "已完成登录。",
  loginFailed: "登录失败。",
  loginCancelled: "已取消登录。",
  openVerification: "打开验证页面",
  deviceCodeLabel: "设备验证码",
  copyCode: "复制验证码",
  copied: "已复制",
  sandboxReadOnly: "只读",
  sandboxWorkspaceWrite: "工作区可写",
  sandboxFullAccess: "完全访问",
  policyUntrusted: "仅受信任自动",
  policyOnRequest: "按需询问",
  policyNever: "从不询问",
  updatedAt: "更新于",
  actionFailed: "操作执行失败。",
  allThreads: "全部会话",
  recentThreads: "最近会话",
  switchThread: "切换会话",
  usageTrends: "用量趋势",
  hideTrends: "收起",
  moreActions: "更多操作",
  composerOptions: "参数设置",
  pendingApproval: "待确认",
  hubPromptPlaceholder: "给 Codex 派发新任务，或点击下方会话继续对话…",
  threadPromptPlaceholder: "继续向 Codex 发消息，直接在本机目录中排查、修改或执行命令…",
  workspacePicker: "工作目录",
  defaultWorkspace: "默认目录",
  recent14Days: "近 14 日用量",
  justNow: "刚刚",
  minutesAgoSuffix: " 分钟前",
  hoursAgoSuffix: " 小时前",
  yesterday: "昨天",
  daysAgoSuffix: " 天前",
  resetsInPrefix: "",
  resetsInSuffix: " 后重置",
};

const ja: typeof en = {
  title: "Codex",
  subtitle: "ローカル Codex CLI のスレッド・承認・利用枠ワークスペース",
  home: "Codex ホーム",
  chooseHome: "ホームを選択",
  newThread: "新規スレッド",
  usage: "利用状況",
  refresh: "更新",
  refreshing: "更新中",
  refreshed: "更新完了",
  retry: "再試行",
  unavailable:
    "選択されたデバイスはオフラインです。オンラインにして更新してください。",
  overviewFailed: "このデバイス上のローカル Codex ランタイムに接続できません。",
  runtimeMissing: "このデバイスで Codex CLI を利用できません。",
  runtimeNoAppServer:
    "現在の Codex CLI は app-server ストリーミングに対応していません。",
  settingsTitle: "ローカル Codex ランタイム",
  settingsSubtitle:
    "選択されたオンラインデバイスのローカル Codex CLI と $CODEX_HOME に直接接続します（個別のサービス接続は不要です）。",
  settingsRuntimeSection: "Codex CLI ステータス",
  settingsRuntimeReady: "利用可能",
  settingsRuntimeUnavailable: "未検出",
  settingsAppServerReady: "app-server 対応",
  settingsAppServerMissing: "app-server 非対応",
  settingsHomesSection: "検出された Codex ホーム",
  settingsHomesEmpty:
    "ローカルの Codex ホームが見つかりません。デバイスで `codex login` を実行するか Codex タブを開いてください。",
  settingsDefaultBadge: "既定",
  settingsChecking: "ローカル Codex ランタイムを確認中…",
  settingsInstallHint:
    "選択デバイスに Codex CLI（`npm i -g @openai/codex`）または Codex Desktop をインストールし、更新をクリックしてください。",
  tabsThreads: "スレッド",
  tabsChat: "チャット",
  tabsUsage: "利用状況",
  searchPlaceholder: "スレッドを検索…",
  activeThreads: "アクティブ",
  archivedThreads: "アーカイブ済",
  allWorkspaces: "すべてのワークスペース",
  noThreads: "この Codex ホームにスレッドはありません。",
  loadMore: "さらに読み込む",
  loadEarlier: "以前のターンを読み込む",
  earlierTurnsSuffix: "件の過去のターン",
  emptyThreadHistory: "この会話にはまだ表示できるメッセージがありません。",
  stepsGroupLabel: "件のステップ",
  commandsCountLabel: "件のコマンド",
  filesCountLabel: "件のファイル変更",
  toolsCountLabel: "件のツール呼び出し",
  reasoningCountLabel: "件の思考",
  plansCountLabel: "件の計画",
  loadingThreads: "スレッドを読み込み中…",
  loadingThread: "会話を読み込み中…",
  loadingUsage: "アカウントと利用状況を読み込み中…",
  tokensLabel: "tokens",
  untitledThread: "無題のスレッド",
  statusIdle: "待機中",
  statusRunning: "実行中",
  statusExternalActive: "外部で実行中",
  statusError: "エラー",
  externalActiveNotice:
    "このスレッドは別のローカル Codex セッションで実行中です。更新して最新結果を取得してください。",
  rename: "名前変更",
  renamePlaceholder: "新しいタイトル",
  save: "保存",
  cancel: "キャンセル",
  archive: "アーカイブ",
  unarchive: "復元",
  fork: "フォーク",
  deleteAction: "削除",
  emptyConversationTitle: "新しい Codex スレッドを開始",
  emptyConversationHint:
    "作業ディレクトリとモデル設定を選び、プロンプトを送信してください。",
  workspaceDir: "作業ディレクトリ",
  workspaceDirPlaceholder: "任意の絶対パス（未指定時は既定ワークスペース）",
  modelLabel: "モデル",
  effortLabel: "推論強度",
  sandboxLabel: "サンドボックス",
  approvalPolicyLabel: "承認ポリシー",
  profileLabel: "プロファイル",
  defaultOption: "デフォルト",
  promptPlaceholder: "コード調査、編集、コマンド実行を指示…",
  steerPlaceholder: "実行中のターンに追加指示を送信…",
  send: "送信",
  sending: "送信中…",
  steer: "誘導",
  interrupt: "中断",
  reasoningTitle: "推論概要",
  commandTitle: "コマンド実行",
  fileChangeTitle: "ファイル変更",
  toolCallTitle: "ツール呼び出し",
  planTitle: "計画",
  errorTitle: "エラー",
  exitCodeLabel: "終了コード",
  approvalRequired: "承認が必要",
  approvalCommand: "コマンド実行承認",
  approvalFileChange: "ファイル変更承認",
  approvalPermissions: "権限承認",
  approvalUserInput: "入力要求",
  accept: "承認",
  acceptForSession: "セッション中は承認",
  decline: "拒否",
  submitAnswers: "回答を送信",
  answerPlaceholder: "回答を入力…",
  accountSection: "アカウントとサブスクリプション",
  authChatGPT: "ChatGPT",
  authApiKey: "API キー",
  authNone: "未ログイン",
  homeKindDefault: "既定",
  homeKindProfile: "プロファイル",
  homeKindWsl: "WSL",
  planLabel: "プラン",
  activeUntil: "有効期限",
  heldBanner: "このアカウントの Codex 利用は現在制限されています。",
  rateLimitsSection: "レート制限",
  windowPrimary: "5 時間枠",
  windowSecondary: "7 日枠",
  windowSuffix: "枠",
  usedSuffix: "使用済",
  resetsIn: "リセットまで",
  creditsSection: "クレジット・利用上限",
  unlimitedCredits: "無制限",
  overageReached: "超過上限に達しました",
  spendReached: "利用上限に達しました",
  balanceLabel: "残高",
  modelAvailabilitySection: "モデル利用可否",
  modelAvailable: "利用可能",
  modelLimited: "制限中",
  resetCreditsSection: "制限リセットクレジット",
  resetCreditsAvailable: "件利用可能",
  consumeCredit: "使用する",
  consuming: "適用中…",
  noResetCredits: "利用可能なリセットクレジットはありません。",
  statsSection: "利用統計",
  lifetimeTokens: "累計トークン",
  peakDaily: "日次最大",
  streakDays: "連続日数",
  localThreads: "ローカルスレッド",
  localTokens: "ローカルトークン",
  dailyUsageTitle: "日次トークン推移",
  magpieSection: "Magpie ゲートウェイ",
  magpieReachable: "到達可能",
  magpieConfigured: "設定済み",
  magpieDetected: "ローカル検出",
  signInSection: "認証",
  signInBrowser: "ブラウザでサインイン (PKCE)",
  signInDevice: "デバイスコードでサインイン",
  cancelSignIn: "キャンセル",
  loginPending: "認証完了を待機中…",
  loginCompleted: "サインインしました。",
  loginFailed: "サインインに失敗しました。",
  loginCancelled: "サインインをキャンセルしました。",
  openVerification: "認証ページを開く",
  deviceCodeLabel: "認証コード",
  copyCode: "コードをコピー",
  copied: "コピー済",
  sandboxReadOnly: "読み取り専用",
  sandboxWorkspaceWrite: "ワークスペース書込",
  sandboxFullAccess: "フルアクセス",
  policyUntrusted: "信頼済みのみ自動",
  policyOnRequest: "必要時に確認",
  policyNever: "確認しない",
  updatedAt: "更新",
  actionFailed: "操作に失敗しました。",
  allThreads: "すべてのスレッド",
  recentThreads: "最近のスレッド",
  switchThread: "スレッドを切替",
  usageTrends: "利用推移",
  hideTrends: "閉じる",
  moreActions: "その他の操作",
  composerOptions: "実行オプション",
  pendingApproval: "承認待ち",
  hubPromptPlaceholder: "Codex にタスクを送信、または下のスレッドを選択…",
  threadPromptPlaceholder: "Codex に調査・編集・コマンド実行を指示…",
  workspacePicker: "ディレクトリ",
  defaultWorkspace: "既定ディレクトリ",
  recent14Days: "直近 14 日間",
  justNow: "たった今",
  minutesAgoSuffix: "分前",
  hoursAgoSuffix: "時間前",
  yesterday: "昨日",
  daysAgoSuffix: "日前",
  resetsInPrefix: "リセットまで ",
  resetsInSuffix: "",
};

export type CodexLabels = typeof en;

export function labels(language: string | undefined): CodexLabels {
  return language?.startsWith("zh") ? zh : language?.startsWith("ja") ? ja : en;
}

export function authModeLabel(copy: CodexLabels, mode: CodexAuthMode): string {
  if (mode === "chatgpt") return copy.authChatGPT;
  if (mode === "api_key") return copy.authApiKey;
  return copy.authNone;
}

export function homeKindLabel(copy: CodexLabels, kind: CodexHomeKind): string {
  if (kind === "profile") return copy.homeKindProfile;
  if (kind === "wsl") return copy.homeKindWsl;
  return copy.homeKindDefault;
}

export function threadStatusLabel(
  copy: CodexLabels,
  status: CodexThreadStatus,
): string {
  switch (status) {
    case "running":
      return copy.statusRunning;
    case "external_active":
      return copy.statusExternalActive;
    case "error":
      return copy.statusError;
    default:
      return copy.statusIdle;
  }
}

export function sandboxLabel(
  copy: CodexLabels,
  mode: CodexSandboxMode,
): string {
  if (mode === "read-only") return copy.sandboxReadOnly;
  if (mode === "danger-full-access") return copy.sandboxFullAccess;
  return copy.sandboxWorkspaceWrite;
}

export function approvalPolicyLabel(
  copy: CodexLabels,
  policy: CodexApprovalPolicy,
): string {
  switch (policy) {
    case "untrusted":
      return copy.policyUntrusted;
    case "never":
      return copy.policyNever;
    default:
      return copy.policyOnRequest;
  }
}

export function formatTokens(count: number | undefined): string {
  if (count === undefined || !Number.isFinite(count)) return "—";
  if (count >= 1_000_000_000) return `${(count / 1_000_000_000).toFixed(1)}B`;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}k`;
  return String(Math.round(count));
}

export function formatPercent(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "—";
  return `${Math.round(Math.min(100, Math.max(0, value)))}%`;
}

export function formatRateWindowBadge(
  windowMinutes: number | undefined,
  fallback: string,
): string {
  if (!windowMinutes || !Number.isFinite(windowMinutes) || windowMinutes <= 0) {
    return fallback;
  }
  if (windowMinutes >= 1440 && windowMinutes % 1440 === 0) {
    return `${windowMinutes / 1440}d`;
  }
  if (windowMinutes >= 60 && windowMinutes % 60 === 0) {
    return `${windowMinutes / 60}h`;
  }
  return `${Math.round(windowMinutes)}m`;
}

export function formatRateWindowLabel(
  copy: CodexLabels,
  windowMinutes: number | undefined,
  fallback: string,
): string {
  if (windowMinutes === 300) return copy.windowPrimary;
  if (windowMinutes === 10080) return copy.windowSecondary;
  if (!windowMinutes || !Number.isFinite(windowMinutes) || windowMinutes <= 0) {
    return fallback;
  }
  return `${formatRateWindowBadge(windowMinutes, "")} ${copy.windowSuffix}`;
}

export function formatCountdown(
  resetsAt: string | undefined,
  resetAfterSeconds: number | undefined,
  nowMs = Date.now(),
): string {
  let seconds = resetAfterSeconds;
  if (resetsAt) {
    const parsed = Date.parse(resetsAt);
    if (Number.isFinite(parsed)) {
      seconds = Math.max(0, Math.round((parsed - nowMs) / 1000));
    }
  }
  if (seconds === undefined || !Number.isFinite(seconds)) return "—";
  if (seconds <= 60) return "<1m";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function formatShortDate(value: string | undefined): string {
  if (!value) return "—";
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return value;
  return new Date(parsed).toLocaleDateString();
}

export function formatClockTime(value: number | string | undefined): string {
  if (value === undefined || value === "") return "—";
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString();
}

export function shortWorkspacePath(cwd: string): string {
  if (!cwd) return "";
  const parts = cwd.replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts.length <= 2) return cwd;
  return `…/${parts.slice(-2).join("/")}`;
}

export function folderBaseName(cwd: string): string {
  if (!cwd) return "";
  const parts = cwd.replace(/\\/g, "/").split("/").filter(Boolean);
  return parts[parts.length - 1] ?? cwd;
}

export function formatRelativeTime(
  copy: CodexLabels,
  iso: string | undefined,
  nowMs = Date.now(),
): string {
  if (!iso) return "";
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "";
  const diffSeconds = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSeconds < 60) return copy.justNow;
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `${minutes}${copy.minutesAgoSuffix}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}${copy.hoursAgoSuffix}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return copy.yesterday;
  if (days < 30) return `${days}${copy.daysAgoSuffix}`;
  return formatShortDate(iso);
}

export function formatResetPhrase(
  copy: CodexLabels,
  resetsAt: string | undefined,
  resetAfterSeconds: number | undefined,
  nowMs = Date.now(),
): string {
  const countdown = formatCountdown(resetsAt, resetAfterSeconds, nowMs);
  if (countdown === "—") return "—";
  return `${copy.resetsInPrefix}${countdown}${copy.resetsInSuffix}`;
}

export function hasMeaningfulBalance(balance: string | undefined): boolean {
  if (!balance) return false;
  const normalized = balance.trim().replace(/^[$€£¥]/, "").trim();
  if (!normalized) return false;
  const numeric = Number(normalized);
  if (Number.isFinite(numeric)) return numeric > 0;
  return true;
}

export function formatPlanLabel(
  copy: CodexLabels,
  account: Pick<CodexAccountStatus, "planType" | "authMode">,
): string {
  const normalized = account.planType?.trim();
  if (!normalized) return authModeLabel(copy, account.authMode);
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function formatCreditsNotice(
  copy: CodexLabels,
  account: Pick<CodexAccountStatus, "credits" | "spendControl">,
): string | null {
  if (account.credits?.unlimited) return copy.unlimitedCredits;
  if (hasMeaningfulBalance(account.credits?.balance)) {
    return `${copy.balanceLabel}: ${account.credits?.balance}`;
  }
  if (account.spendControl?.reached) return copy.spendReached;
  if (account.credits?.overageLimitReached) return copy.overageReached;
  return null;
}
