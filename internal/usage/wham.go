package usage

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/auth"
)

const DefaultChatGPTBaseURL = "https://chatgpt.com/backend-api"

type RateWindow struct {
	UsedPercent       float64
	WindowMinutes     int
	ResetsAt          string
	ResetAfterSeconds *int64
}

type RateLimits struct {
	Primary   *RateWindow
	Secondary *RateWindow
	LimitName string
	PlanType  string
}

type Credits struct {
	HasCredits          bool
	Unlimited           bool
	OverageLimitReached bool
	Balance             string
}

type SpendControl struct {
	Reached          bool
	Source           string
	Unit             string
	Limit            *float64
	Used             *float64
	Remaining        *float64
	UsedPercent      *float64
	RemainingPercent *float64
	ResetsAt         string
}

type ModelUsageEntry struct {
	Available          bool
	AvailableAt        string
	CreditsWouldEnable *bool
}

type ResetCreditItem struct {
	ID        string
	ResetType string
	Status    string
	GrantedAt string
	ExpiresAt string
}

type ResetCredits struct {
	AvailableCount           int
	ApplicableAvailableCount *int
	Credits                  []ResetCreditItem
}

type WHAMSnapshot struct {
	PlanType             string
	WorkspaceName        string
	AccountID            string
	CodexHeld            bool
	HoldReason           string
	OrdinaryUsageAllowed *bool
	RateLimits           *RateLimits
	Credits              *Credits
	SpendControl         *SpendControl
	ModelUsage           map[string]ModelUsageEntry
	ResetCredits         *ResetCredits
	FetchedAt            time.Time
}

type ConsumeResetResult struct {
	Code         string
	WindowsReset []string
}

type Client struct {
	HTTPClient *http.Client
	BaseURL    string
	Version    string
	CacheTTL   time.Duration

	mu    sync.Mutex
	cache map[string]cachedWHAM
}

type cachedWHAM struct {
	snapshot  WHAMSnapshot
	expiresAt time.Time
}

func NewClient(httpClient *http.Client, codexVersion string) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 12 * time.Second}
	}
	if strings.TrimSpace(codexVersion) == "" {
		codexVersion = "0.174.0"
	}
	return &Client{
		HTTPClient: httpClient,
		BaseURL:    DefaultChatGPTBaseURL,
		Version:    codexVersion,
		CacheTTL:   60 * time.Second,
		cache:      map[string]cachedWHAM{},
	}
}

func (client *Client) FetchUsage(
	ctx context.Context,
	cacheKey string,
	creds auth.Credentials,
	forceRefresh bool,
) (WHAMSnapshot, error) {
	if creds.Mode != auth.AuthModeChatGPT || creds.AccessToken == "" {
		return WHAMSnapshot{}, errors.New("chatgpt credentials unavailable")
	}
	if !forceRefresh && cacheKey != "" {
		client.mu.Lock()
		entry, exists := client.cache[cacheKey]
		client.mu.Unlock()
		if exists && time.Now().Before(entry.expiresAt) {
			return entry.snapshot, nil
		}
	}
	baseURL := strings.TrimRight(client.BaseURL, "/")
	if baseURL == "" {
		baseURL = DefaultChatGPTBaseURL
	}
	usageBody, err := client.doAuthedRequest(ctx, http.MethodGet, baseURL+"/wham/usage", creds, nil)
	if err != nil {
		return WHAMSnapshot{}, err
	}
	snapshot, err := parseWHAMUsagePayload(usageBody)
	if err != nil {
		return WHAMSnapshot{}, err
	}
	if snapshot.ResetCredits == nil {
		if resetBody, resetErr := client.doAuthedRequest(ctx, http.MethodGet, baseURL+"/wham/rate-limit-reset-credits", creds, nil); resetErr == nil {
			if parsedResets := parseResetCreditsPayload(resetBody); parsedResets != nil {
				snapshot.ResetCredits = parsedResets
			}
		}
	}
	snapshot.FetchedAt = time.Now().UTC()
	if cacheKey != "" {
		ttl := client.CacheTTL
		if ttl <= 0 {
			ttl = 60 * time.Second
		}
		client.mu.Lock()
		client.cache[cacheKey] = cachedWHAM{
			snapshot:  snapshot,
			expiresAt: time.Now().Add(ttl),
		}
		client.mu.Unlock()
	}
	return snapshot, nil
}

func (client *Client) ConsumeResetCredit(
	ctx context.Context,
	cacheKey string,
	creds auth.Credentials,
	creditID string,
) (ConsumeResetResult, error) {
	if creds.Mode != auth.AuthModeChatGPT || creds.AccessToken == "" {
		return ConsumeResetResult{}, errors.New("chatgpt credentials unavailable")
	}
	baseURL := strings.TrimRight(client.BaseURL, "/")
	if baseURL == "" {
		baseURL = DefaultChatGPTBaseURL
	}
	payload := map[string]string{
		"redeem_request_id": uuid.NewString(),
	}
	if strings.TrimSpace(creditID) != "" {
		payload["credit_id"] = strings.TrimSpace(creditID)
	}
	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return ConsumeResetResult{}, err
	}
	rawResp, err := client.doAuthedRequest(ctx, http.MethodPost, baseURL+"/wham/rate-limit-reset-credits/consume", creds, bodyBytes)
	if err != nil {
		return ConsumeResetResult{}, err
	}
	var parsed struct {
		Code         string   `json:"code"`
		Status       string   `json:"status"`
		WindowsReset []string `json:"windows_reset"`
	}
	if err := json.Unmarshal(rawResp, &parsed); err != nil {
		return ConsumeResetResult{}, err
	}
	client.Invalidate(cacheKey)
	code := strings.TrimSpace(parsed.Code)
	if code == "" {
		code = strings.TrimSpace(parsed.Status)
	}
	if code == "" {
		code = "redeemed"
	}
	windows := parsed.WindowsReset
	if windows == nil {
		windows = []string{}
	}
	return ConsumeResetResult{
		Code:         code,
		WindowsReset: windows,
	}, nil
}

func (client *Client) Invalidate(cacheKey string) {
	if cacheKey == "" {
		return
	}
	client.mu.Lock()
	delete(client.cache, cacheKey)
	client.mu.Unlock()
}

func (client *Client) doAuthedRequest(
	ctx context.Context,
	method string,
	targetURL string,
	creds auth.Credentials,
	body []byte,
) ([]byte, error) {
	var bodyReader io.Reader
	if body != nil {
		bodyReader = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, targetURL, bodyReader)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+creds.AccessToken)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("originator", "codex_cli_rs")
	req.Header.Set("User-Agent", fmt.Sprintf("codex_cli_rs/%s (%s; %s)", client.Version, runtime.GOOS, runtime.GOARCH))
	if creds.AccountID != "" {
		req.Header.Set("chatgpt-account-id", creds.AccountID)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	httpClient := client.HTTPClient
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 12 * time.Second}
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	rawBody, err := io.ReadAll(io.LimitReader(resp.Body, 256<<10))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("wham api %s failed with HTTP %d", targetURL, resp.StatusCode)
	}
	return rawBody, nil
}

type rawWHAMWindow struct {
	UsedPercent       float64 `json:"used_percent"`
	LimitWindowSecs   int64   `json:"limit_window_seconds"`
	ResetAfterSeconds *int64  `json:"reset_after_seconds"`
	ResetAt           *int64  `json:"reset_at"`
}

type rawWHAMRateLimit struct {
	Allowed         *bool          `json:"allowed"`
	LimitReached    bool           `json:"limit_reached"`
	PrimaryWindow   *rawWHAMWindow `json:"primary_window"`
	SecondaryWindow *rawWHAMWindow `json:"secondary_window"`
}

type rawWHAMCredits struct {
	HasCredits          bool `json:"has_credits"`
	Unlimited           bool `json:"unlimited"`
	OverageLimitReached bool `json:"overage_limit_reached"`
	Balance             any  `json:"balance"`
}

func parseWHAMUsagePayload(raw []byte) (WHAMSnapshot, error) {
	var payload struct {
		PlanType      string            `json:"plan_type"`
		WorkspaceName string            `json:"workspace_name"`
		AccountID     string            `json:"account_id"`
		RateLimit     *rawWHAMRateLimit `json:"rate_limit"`
		Credits       *rawWHAMCredits   `json:"credits"`
		SpendControl  *struct {
			Reached          bool     `json:"reached"`
			LimitReached     bool     `json:"limit_reached"`
			Source           string   `json:"source"`
			Unit             string   `json:"unit"`
			Limit            *float64 `json:"limit"`
			Used             *float64 `json:"used"`
			Remaining        *float64 `json:"remaining"`
			UsedPercent      *float64 `json:"used_percent"`
			RemainingPercent *float64 `json:"remaining_percent"`
			ResetsAt         any      `json:"resets_at"`
		} `json:"spend_control"`
		ModelUsage map[string]struct {
			Available          bool  `json:"available"`
			AvailableAt        any   `json:"available_at"`
			CreditsWouldEnable *bool `json:"credits_would_enable"`
		} `json:"model_usage"`
		ResetCredits json.RawMessage `json:"rate_limit_reset_credits"`
		HoldReason   string          `json:"hold_reason"`
		CodexHeld    bool            `json:"codex_held"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return WHAMSnapshot{}, err
	}
	snapshot := WHAMSnapshot{
		PlanType:      strings.TrimSpace(payload.PlanType),
		WorkspaceName: strings.TrimSpace(payload.WorkspaceName),
		AccountID:     strings.TrimSpace(payload.AccountID),
		CodexHeld:     payload.CodexHeld,
		HoldReason:    strings.TrimSpace(payload.HoldReason),
	}
	if payload.RateLimit != nil {
		snapshot.OrdinaryUsageAllowed = payload.RateLimit.Allowed
		snapshot.RateLimits = &RateLimits{
			Primary:   convertWHAMWindow(payload.RateLimit.PrimaryWindow),
			Secondary: convertWHAMWindow(payload.RateLimit.SecondaryWindow),
			PlanType:  snapshot.PlanType,
		}
	}
	if payload.Credits != nil {
		snapshot.Credits = &Credits{
			HasCredits:          payload.Credits.HasCredits,
			Unlimited:           payload.Credits.Unlimited,
			OverageLimitReached: payload.Credits.OverageLimitReached,
			Balance:             formatBalanceValue(payload.Credits.Balance),
		}
	}
	if payload.SpendControl != nil {
		reached := payload.SpendControl.Reached || payload.SpendControl.LimitReached
		snapshot.SpendControl = &SpendControl{
			Reached:          reached,
			Source:           strings.TrimSpace(payload.SpendControl.Source),
			Unit:             strings.TrimSpace(payload.SpendControl.Unit),
			Limit:            payload.SpendControl.Limit,
			Used:             payload.SpendControl.Used,
			Remaining:        payload.SpendControl.Remaining,
			UsedPercent:      payload.SpendControl.UsedPercent,
			RemainingPercent: payload.SpendControl.RemainingPercent,
			ResetsAt:         formatTimestampValue(payload.SpendControl.ResetsAt),
		}
	}
	if len(payload.ModelUsage) > 0 {
		snapshot.ModelUsage = make(map[string]ModelUsageEntry, len(payload.ModelUsage))
		for modelKey, entry := range payload.ModelUsage {
			snapshot.ModelUsage[modelKey] = ModelUsageEntry{
				Available:          entry.Available,
				AvailableAt:        formatTimestampValue(entry.AvailableAt),
				CreditsWouldEnable: entry.CreditsWouldEnable,
			}
		}
	}
	if len(payload.ResetCredits) > 0 && string(bytes.TrimSpace(payload.ResetCredits)) != "null" {
		snapshot.ResetCredits = parseResetCreditsPayload(payload.ResetCredits)
	}
	applyCodexHeldRule(&snapshot, payload.RateLimit)
	return snapshot, nil
}

func applyCodexHeldRule(snapshot *WHAMSnapshot, rateLimit *rawWHAMRateLimit) {
	if snapshot.CodexHeld {
		return
	}
	if snapshot.SpendControl != nil && snapshot.SpendControl.Reached {
		snapshot.CodexHeld = true
		if snapshot.HoldReason == "" {
			snapshot.HoldReason = "spend_control_reached"
		}
		return
	}
	if rateLimit != nil {
		blocked := (rateLimit.Allowed != nil && !*rateLimit.Allowed) || rateLimit.LimitReached
		if blocked {
			canFallbackToCredits := snapshot.Credits != nil &&
				(snapshot.Credits.Unlimited || (snapshot.Credits.HasCredits && !snapshot.Credits.OverageLimitReached))
			if !canFallbackToCredits {
				snapshot.CodexHeld = true
				if snapshot.HoldReason == "" {
					snapshot.HoldReason = "rate_limit_reached"
				}
			}
		}
	}
}

func parseResetCreditsPayload(raw []byte) *ResetCredits {
	var payload struct {
		AvailableCount           int  `json:"available_count"`
		ApplicableAvailableCount *int `json:"applicable_available_count"`
		Credits                  []struct {
			ID        string `json:"id"`
			CreditID  string `json:"credit_id"`
			ResetType string `json:"reset_type"`
			Status    string `json:"status"`
			GrantedAt any    `json:"granted_at"`
			ExpiresAt any    `json:"expires_at"`
		} `json:"credits"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil
	}
	items := make([]ResetCreditItem, 0, len(payload.Credits))
	for _, entry := range payload.Credits {
		itemID := strings.TrimSpace(entry.ID)
		if itemID == "" {
			itemID = strings.TrimSpace(entry.CreditID)
		}
		if itemID == "" {
			continue
		}
		items = append(items, ResetCreditItem{
			ID:        itemID,
			ResetType: strings.TrimSpace(entry.ResetType),
			Status:    strings.TrimSpace(entry.Status),
			GrantedAt: formatTimestampValue(entry.GrantedAt),
			ExpiresAt: formatTimestampValue(entry.ExpiresAt),
		})
	}
	return &ResetCredits{
		AvailableCount:           payload.AvailableCount,
		ApplicableAvailableCount: payload.ApplicableAvailableCount,
		Credits:                  items,
	}
}

func convertWHAMWindow(raw *rawWHAMWindow) *RateWindow {
	if raw == nil {
		return nil
	}
	minutes := int(raw.LimitWindowSecs / 60)
	if minutes <= 0 && raw.LimitWindowSecs > 0 {
		minutes = 1
	}
	resetsAt := ""
	if raw.ResetAt != nil && *raw.ResetAt > 0 {
		resetsAt = time.Unix(*raw.ResetAt, 0).UTC().Format(time.RFC3339)
	}
	return &RateWindow{
		UsedPercent:       raw.UsedPercent,
		WindowMinutes:     minutes,
		ResetsAt:          resetsAt,
		ResetAfterSeconds: raw.ResetAfterSeconds,
	}
}

func formatBalanceValue(val any) string {
	switch typed := val.(type) {
	case string:
		return strings.TrimSpace(typed)
	case float64:
		return strconv.FormatFloat(typed, 'f', -1, 64)
	default:
		return ""
	}
}

func formatTimestampValue(val any) string {
	switch typed := val.(type) {
	case string:
		return strings.TrimSpace(typed)
	case float64:
		if typed <= 0 {
			return ""
		}
		secs := int64(typed)
		if secs > 1_000_000_000_000 {
			return time.UnixMilli(secs).UTC().Format(time.RFC3339)
		}
		return time.Unix(secs, 0).UTC().Format(time.RFC3339)
	default:
		return ""
	}
}
