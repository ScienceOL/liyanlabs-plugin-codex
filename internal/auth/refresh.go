package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const (
	OpenAIOAuthClientID = "app_EMoamEEZ73f0CkXaXp7hrann"
	DefaultAuthBaseURL  = "https://auth.openai.com"
)

type Refresher struct {
	Client      *http.Client
	AuthBaseURL string
	ClientID    string
	Now         func() time.Time
}

func NewRefresher(httpClient *http.Client) *Refresher {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	return &Refresher{
		Client:      httpClient,
		AuthBaseURL: DefaultAuthBaseURL,
		ClientID:    OpenAIOAuthClientID,
		Now:         time.Now,
	}
}

func (refresher *Refresher) NeedsRefresh(creds Credentials) bool {
	if creds.Mode != AuthModeChatGPT || creds.RefreshToken == "" {
		return false
	}
	if creds.AccessToken == "" {
		return true
	}
	if creds.Claims.ExpiresAt.IsZero() {
		return false
	}
	nowFunc := refresher.Now
	if nowFunc == nil {
		nowFunc = time.Now
	}
	return !creds.Claims.ExpiresAt.After(nowFunc().Add(5 * time.Minute))
}

func (refresher *Refresher) EnsureFresh(
	ctx context.Context,
	homeDir string,
	canonicalHomeDir string,
	storeMode string,
	forceRefresh bool,
) (Credentials, error) {
	current, err := LoadCredentials(homeDir, canonicalHomeDir, storeMode)
	if err != nil {
		return current, err
	}
	if current.Mode != AuthModeChatGPT || current.RefreshToken == "" {
		return current, nil
	}
	if !forceRefresh && !refresher.NeedsRefresh(current) {
		return current, nil
	}
	var refreshed Credentials
	lockErr := WithAuthLock(homeDir, 8*time.Second, func() error {
		latest, loadErr := LoadCredentials(homeDir, canonicalHomeDir, storeMode)
		if loadErr != nil {
			return loadErr
		}
		if latest.Mode != AuthModeChatGPT || latest.RefreshToken == "" {
			refreshed = latest
			return nil
		}
		if latest.AccessToken != current.AccessToken && !refresher.NeedsRefresh(latest) {
			refreshed = latest
			return nil
		}
		if !forceRefresh && !refresher.NeedsRefresh(latest) {
			refreshed = latest
			return nil
		}
		tokenResp, refreshErr := refresher.exchangeRefreshToken(ctx, latest.RefreshToken)
		if refreshErr != nil {
			if strings.Contains(strings.ToLower(refreshErr.Error()), "refresh_token_reused") {
				reloaded, reloadErr := LoadCredentials(homeDir, canonicalHomeDir, storeMode)
				if reloadErr == nil && reloaded.AccessToken != "" && reloaded.AccessToken != latest.AccessToken {
					refreshed = reloaded
					return nil
				}
			}
			return refreshErr
		}
		nextRefresh := tokenResp.RefreshToken
		if nextRefresh == "" {
			nextRefresh = latest.RefreshToken
		}
		nextID := tokenResp.IDToken
		if nextID == "" {
			nextID = latest.IDToken
		}
		nextAccess := tokenResp.AccessToken
		if nextAccess == "" {
			nextAccess = latest.AccessToken
		}
		claims := ParseJWTClaims(nextID, nextAccess)
		accountID := latest.AccountID
		if claims.AccountID != "" {
			accountID = claims.AccountID
		}
		nowFunc := refresher.Now
		if nowFunc == nil {
			nowFunc = time.Now
		}
		updatedDoc := AuthFile{
			AuthMode: "chatgpt",
			Tokens: &TokenSet{
				IDToken:      nextID,
				AccessToken:  nextAccess,
				RefreshToken: nextRefresh,
				AccountID:    accountID,
			},
			LastRefresh: nowFunc().UTC().Format(time.RFC3339),
		}
		if saveErr := SaveCredentials(homeDir, canonicalHomeDir, storeMode, updatedDoc); saveErr != nil {
			return saveErr
		}
		refreshed = Credentials{
			Mode:         AuthModeChatGPT,
			AccessToken:  nextAccess,
			RefreshToken: nextRefresh,
			IDToken:      nextID,
			AccountID:    accountID,
			LastRefresh:  updatedDoc.LastRefresh,
			Claims:       claims,
			StorageKind:  latest.StorageKind,
		}
		return nil
	})
	if lockErr != nil {
		return current, lockErr
	}
	return refreshed, nil
}

type oauthTokenResponse struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	IDToken      string `json:"id_token"`
	TokenType    string `json:"token_type"`
	ExpiresIn    int64  `json:"expires_in"`
	Error        any    `json:"error"`
	ErrorDesc    string `json:"error_description"`
}

func (refresher *Refresher) exchangeRefreshToken(ctx context.Context, refreshToken string) (oauthTokenResponse, error) {
	baseURL := strings.TrimRight(refresher.AuthBaseURL, "/")
	if baseURL == "" {
		baseURL = DefaultAuthBaseURL
	}
	clientID := refresher.ClientID
	if clientID == "" {
		clientID = OpenAIOAuthClientID
	}
	payload := map[string]string{
		"client_id":     clientID,
		"grant_type":    "refresh_token",
		"refresh_token": refreshToken,
		"scope":         "openid profile email",
	}
	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return oauthTokenResponse{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/oauth/token", bytes.NewReader(bodyBytes))
	if err != nil {
		return oauthTokenResponse{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	httpClient := refresher.Client
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		return oauthTokenResponse{}, err
	}
	defer resp.Body.Close()
	rawBody, err := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
	if err != nil {
		return oauthTokenResponse{}, err
	}
	var parsed oauthTokenResponse
	_ = json.Unmarshal(rawBody, &parsed)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		errText := extractOAuthError(rawBody, parsed, resp.StatusCode)
		return oauthTokenResponse{}, errors.New(errText)
	}
	if parsed.AccessToken == "" {
		return oauthTokenResponse{}, errors.New("oauth token refresh returned empty access_token")
	}
	return parsed, nil
}

func extractOAuthError(rawBody []byte, parsed oauthTokenResponse, statusCode int) string {
	if errStr, ok := parsed.Error.(string); ok && errStr != "" {
		if parsed.ErrorDesc != "" {
			return fmt.Sprintf("oauth error (%d): %s: %s", statusCode, errStr, parsed.ErrorDesc)
		}
		return fmt.Sprintf("oauth error (%d): %s", statusCode, errStr)
	}
	if errMap, ok := parsed.Error.(map[string]any); ok {
		if codeVal, ok := errMap["code"].(string); ok && codeVal != "" {
			return fmt.Sprintf("oauth error (%d): %s", statusCode, codeVal)
		}
	}
	snippet := strings.TrimSpace(string(rawBody))
	if len(snippet) > 200 {
		snippet = snippet[:200]
	}
	if snippet != "" {
		return fmt.Sprintf("oauth request failed (%d): %s", statusCode, snippet)
	}
	return fmt.Sprintf("oauth request failed with HTTP %d", statusCode)
}
