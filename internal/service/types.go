package service

type RuntimeStatusDTO struct {
	Available          bool   `json:"available"`
	Version            string `json:"version,omitempty"`
	AppServerSupported bool   `json:"appServerSupported"`
	Error              string `json:"error,omitempty"`
}

type HomeSummaryDTO struct {
	HomeID          string   `json:"homeId"`
	Label           string   `json:"label"`
	Kind            string   `json:"kind"`
	Distro          string   `json:"distro,omitempty"`
	Profiles        []string `json:"profiles"`
	DefaultModel    string   `json:"defaultModel,omitempty"`
	DefaultProvider string   `json:"defaultProvider,omitempty"`
	MagpieDetected  bool     `json:"magpieDetected"`
	AuthMode        string   `json:"authMode"`
	Email           string   `json:"email,omitempty"`
	PlanType        string   `json:"planType,omitempty"`
}

type OverviewDTO struct {
	Runtime       RuntimeStatusDTO `json:"runtime"`
	DefaultHomeID string           `json:"defaultHomeId"`
	Homes         []HomeSummaryDTO `json:"homes"`
}

type RateWindowDTO struct {
	UsedPercent       float64 `json:"usedPercent"`
	WindowMinutes     int     `json:"windowMinutes"`
	ResetsAt          string  `json:"resetsAt,omitempty"`
	ResetAfterSeconds *int64  `json:"resetAfterSeconds,omitempty"`
}

type RateLimitsDTO struct {
	Primary   *RateWindowDTO `json:"primary,omitempty"`
	Secondary *RateWindowDTO `json:"secondary,omitempty"`
	LimitName string         `json:"limitName,omitempty"`
	PlanType  string         `json:"planType,omitempty"`
}

type CreditsDTO struct {
	HasCredits          bool   `json:"hasCredits"`
	Unlimited           bool   `json:"unlimited"`
	OverageLimitReached bool   `json:"overageLimitReached"`
	Balance             string `json:"balance,omitempty"`
}

type SpendControlDTO struct {
	Reached          bool     `json:"reached"`
	Source           string   `json:"source,omitempty"`
	Unit             string   `json:"unit,omitempty"`
	Limit            *float64 `json:"limit,omitempty"`
	Used             *float64 `json:"used,omitempty"`
	Remaining        *float64 `json:"remaining,omitempty"`
	UsedPercent      *float64 `json:"usedPercent,omitempty"`
	RemainingPercent *float64 `json:"remainingPercent,omitempty"`
	ResetsAt         string   `json:"resetsAt,omitempty"`
}

type ModelUsageEntryDTO struct {
	Available          bool   `json:"available"`
	AvailableAt        string `json:"availableAt,omitempty"`
	CreditsWouldEnable *bool  `json:"creditsWouldEnable,omitempty"`
}

type ResetCreditItemDTO struct {
	ID        string `json:"id"`
	ResetType string `json:"resetType"`
	Status    string `json:"status"`
	GrantedAt string `json:"grantedAt,omitempty"`
	ExpiresAt string `json:"expiresAt,omitempty"`
}

type ResetCreditsDTO struct {
	AvailableCount           int                  `json:"availableCount"`
	ApplicableAvailableCount *int                 `json:"applicableAvailableCount,omitempty"`
	Credits                  []ResetCreditItemDTO `json:"credits"`
}

type DailyBucketDTO struct {
	StartDate string `json:"startDate"`
	Tokens    int64  `json:"tokens"`
}

type ProfileUsageDTO struct {
	LifetimeTokens    *int64           `json:"lifetimeTokens,omitempty"`
	PeakDailyTokens   *int64           `json:"peakDailyTokens,omitempty"`
	CurrentStreakDays *int             `json:"currentStreakDays,omitempty"`
	LongestStreakDays *int             `json:"longestStreakDays,omitempty"`
	DailyBuckets      []DailyBucketDTO `json:"dailyBuckets,omitempty"`
}

type LocalStatsDTO struct {
	TotalThreads  int   `json:"totalThreads"`
	TotalTokens   int64 `json:"totalTokens"`
	ActiveThreads int   `json:"activeThreads"`
}

type MagpieStatusDTO struct {
	Detected          bool   `json:"detected"`
	GatewayConfigured bool   `json:"gatewayConfigured"`
	GatewayReachable  bool   `json:"gatewayReachable"`
	BaseURL           string `json:"baseUrl,omitempty"`
	QuotaSyncedAt     string `json:"quotaSyncedAt,omitempty"`
}

type AccountStatusDTO struct {
	HomeID                  string                        `json:"homeId"`
	AuthMode                string                        `json:"authMode"`
	Email                   string                        `json:"email,omitempty"`
	AccountID               string                        `json:"accountId,omitempty"`
	PlanType                string                        `json:"planType,omitempty"`
	WorkspaceName           string                        `json:"workspaceName,omitempty"`
	SubscriptionActiveUntil string                        `json:"subscriptionActiveUntil,omitempty"`
	CodexHeld               bool                          `json:"codexHeld"`
	HoldReason              string                        `json:"holdReason,omitempty"`
	OrdinaryUsageAllowed    *bool                         `json:"ordinaryUsageAllowed,omitempty"`
	RateLimits              *RateLimitsDTO                `json:"rateLimits,omitempty"`
	Credits                 *CreditsDTO                   `json:"credits,omitempty"`
	SpendControl            *SpendControlDTO              `json:"spendControl,omitempty"`
	ModelUsage              map[string]ModelUsageEntryDTO `json:"modelUsage,omitempty"`
	ResetCredits            *ResetCreditsDTO              `json:"resetCredits,omitempty"`
	ProfileUsage            *ProfileUsageDTO              `json:"profileUsage,omitempty"`
	LocalStats              LocalStatsDTO                 `json:"localStats"`
	Magpie                  *MagpieStatusDTO              `json:"magpie,omitempty"`
	FetchedAt               string                        `json:"fetchedAt"`
	Warnings                []string                      `json:"warnings,omitempty"`
}

type ThreadSummaryDTO struct {
	ID              string `json:"id"`
	Title           string `json:"title"`
	Preview         string `json:"preview"`
	CWD             string `json:"cwd"`
	Model           string `json:"model,omitempty"`
	ModelProvider   string `json:"modelProvider,omitempty"`
	ReasoningEffort string `json:"reasoningEffort,omitempty"`
	CreatedAt       string `json:"createdAt"`
	UpdatedAt       string `json:"updatedAt"`
	Archived        bool   `json:"archived"`
	TokensUsed      int64  `json:"tokensUsed"`
	Source          string `json:"source,omitempty"`
	Status          string `json:"status"`
	ActiveExternal  bool   `json:"activeExternal"`
	ForkedFromID    string `json:"forkedFromId,omitempty"`
}

type ThreadsListDTO struct {
	HomeID     string             `json:"homeId"`
	Threads    []ThreadSummaryDTO `json:"threads"`
	NextCursor string             `json:"nextCursor,omitempty"`
	Workspaces []string           `json:"workspaces"`
	Total      *int               `json:"total,omitempty"`
}

type TokenUsageDTO struct {
	InputTokens       int64 `json:"inputTokens"`
	CachedInputTokens int64 `json:"cachedInputTokens"`
	OutputTokens      int64 `json:"outputTokens"`
	ReasoningTokens   int64 `json:"reasoningTokens"`
	TotalTokens       int64 `json:"totalTokens"`
}

type ThreadItemDTO struct {
	ID        string `json:"id"`
	Type      string `json:"type"`
	Text      string `json:"text,omitempty"`
	Summary   string `json:"summary,omitempty"`
	Command   string `json:"command,omitempty"`
	Output    string `json:"output,omitempty"`
	ExitCode  *int   `json:"exitCode,omitempty"`
	Status    string `json:"status,omitempty"`
	Path      string `json:"path,omitempty"`
	Diff      string `json:"diff,omitempty"`
	ToolName  string `json:"toolName,omitempty"`
	Arguments any    `json:"arguments,omitempty"`
	Result    any    `json:"result,omitempty"`
}

type ThreadTurnDTO struct {
	ID          string          `json:"id"`
	Index       int             `json:"index"`
	Status      string          `json:"status"`
	Model       string          `json:"model,omitempty"`
	StartedAt   string          `json:"startedAt,omitempty"`
	CompletedAt string          `json:"completedAt,omitempty"`
	Items       []ThreadItemDTO `json:"items"`
	Usage       *TokenUsageDTO  `json:"usage,omitempty"`
}

type ActiveTurnDTO struct {
	TurnID    string `json:"turnId"`
	State     string `json:"state"`
	Cursor    int64  `json:"cursor"`
	StartedAt string `json:"startedAt,omitempty"`
}

type ApprovalOptionDTO struct {
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
}

type ApprovalQuestionDTO struct {
	ID       string              `json:"id"`
	Header   string              `json:"header,omitempty"`
	Question string              `json:"question"`
	Options  []ApprovalOptionDTO `json:"options,omitempty"`
}

type PendingApprovalDTO struct {
	ApprovalID string                `json:"approvalId"`
	ThreadID   string                `json:"threadId"`
	TurnID     string                `json:"turnId,omitempty"`
	Kind       string                `json:"kind"`
	Title      string                `json:"title"`
	Summary    string                `json:"summary"`
	Command    string                `json:"command,omitempty"`
	CWD        string                `json:"cwd,omitempty"`
	Paths      []string              `json:"paths,omitempty"`
	Diff       string                `json:"diff,omitempty"`
	Questions  []ApprovalQuestionDTO `json:"questions,omitempty"`
	CreatedAt  string                `json:"createdAt"`
}

type ThreadReadDTO struct {
	HomeID           string               `json:"homeId"`
	Thread           ThreadSummaryDTO     `json:"thread"`
	Turns            []ThreadTurnDTO      `json:"turns"`
	TotalTurns       int                  `json:"totalTurns"`
	HasMore          bool                 `json:"hasMore"`
	ActiveTurn       *ActiveTurnDTO       `json:"activeTurn,omitempty"`
	PendingApprovals []PendingApprovalDTO `json:"pendingApprovals"`
}

type PollEventDTO struct {
	Cursor     int64               `json:"cursor"`
	Type       string              `json:"type"`
	ItemID     string              `json:"itemId,omitempty"`
	Text       string              `json:"text,omitempty"`
	Item       *ThreadItemDTO      `json:"item,omitempty"`
	Usage      *TokenUsageDTO      `json:"usage,omitempty"`
	RateLimits *RateLimitsDTO      `json:"rateLimits,omitempty"`
	Approval   *PendingApprovalDTO `json:"approval,omitempty"`
	Error      string              `json:"error,omitempty"`
	Timestamp  string              `json:"timestamp,omitempty"`
}

type TurnPollDTO struct {
	HomeID           string               `json:"homeId"`
	ThreadID         string               `json:"threadId"`
	TurnID           string               `json:"turnId,omitempty"`
	State            string               `json:"state"`
	Cursor           int64                `json:"cursor"`
	Events           []PollEventDTO       `json:"events"`
	PendingApprovals []PendingApprovalDTO `json:"pendingApprovals"`
	Truncated        *bool                `json:"truncated,omitempty"`
}

type ModelInfoDTO struct {
	ID            string   `json:"id"`
	DisplayName   string   `json:"displayName"`
	Description   string   `json:"description,omitempty"`
	Efforts       []string `json:"efforts"`
	DefaultEffort string   `json:"defaultEffort,omitempty"`
	Provider      string   `json:"provider,omitempty"`
	IsFreeOnPaid  *bool    `json:"isFreeOnPaid,omitempty"`
}

type ModelsListDTO struct {
	HomeID        string         `json:"homeId"`
	DefaultModel  string         `json:"defaultModel,omitempty"`
	DefaultEffort string         `json:"defaultEffort,omitempty"`
	Models        []ModelInfoDTO `json:"models"`
}

type AuthLoginStateDTO struct {
	LoginID         string `json:"loginId"`
	HomeID          string `json:"homeId"`
	Mode            string `json:"mode"`
	State           string `json:"state"`
	VerificationURL string `json:"verificationUrl,omitempty"`
	UserCode        string `json:"userCode,omitempty"`
	Email           string `json:"email,omitempty"`
	PlanType        string `json:"planType,omitempty"`
	Error           string `json:"error,omitempty"`
}

type TaskStatusDTO struct {
	HomeID                string `json:"homeId"`
	ThreadID              string `json:"threadId"`
	TurnID                string `json:"turnId,omitempty"`
	State                 string `json:"state"`
	Answer                string `json:"answer,omitempty"`
	PendingApprovalsCount int    `json:"pendingApprovalsCount"`
	TokensUsed            int64  `json:"tokensUsed"`
	Error                 string `json:"error,omitempty"`
}

type TurnStartResultDTO struct {
	HomeID   string `json:"homeId"`
	ThreadID string `json:"threadId"`
	TurnID   string `json:"turnId"`
	Cursor   int64  `json:"cursor"`
	State    string `json:"state"`
}

type TurnSteerResultDTO struct {
	HomeID   string `json:"homeId"`
	ThreadID string `json:"threadId"`
	TurnID   string `json:"turnId"`
	Steered  bool   `json:"steered"`
}

type TurnInterruptResultDTO struct {
	HomeID      string `json:"homeId"`
	ThreadID    string `json:"threadId"`
	TurnID      string `json:"turnId,omitempty"`
	Interrupted bool   `json:"interrupted"`
}

type ApprovalRespondResultDTO struct {
	HomeID     string `json:"homeId"`
	ThreadID   string `json:"threadId"`
	ApprovalID string `json:"approvalId"`
	Resolved   bool   `json:"resolved"`
	Decision   string `json:"decision"`
}

type ThreadManageResultDTO struct {
	HomeID      string `json:"homeId"`
	ThreadID    string `json:"threadId"`
	Action      string `json:"action"`
	NewThreadID string `json:"newThreadId,omitempty"`
	Title       string `json:"title,omitempty"`
	Archived    *bool  `json:"archived,omitempty"`
}

type AuthLoginCancelResultDTO struct {
	LoginID   string `json:"loginId"`
	Cancelled bool   `json:"cancelled"`
}

type ThreadDeleteResultDTO struct {
	HomeID   string `json:"homeId"`
	ThreadID string `json:"threadId"`
	Deleted  bool   `json:"deleted"`
}

type ResetConsumeResultDTO struct {
	HomeID       string   `json:"homeId"`
	CreditID     string   `json:"creditId"`
	Code         string   `json:"code"`
	WindowsReset []string `json:"windowsReset"`
}
