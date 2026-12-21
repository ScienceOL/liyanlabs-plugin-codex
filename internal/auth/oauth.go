package auth

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
)

type LoginMode string

const (
	LoginModeBrowserPKCE LoginMode = "browser_pkce"
	LoginModeDeviceCode  LoginMode = "device_code"
)

type LoginState string

const (
	LoginStatePending   LoginState = "pending"
	LoginStateCompleted LoginState = "completed"
	LoginStateFailed    LoginState = "failed"
	LoginStateCancelled LoginState = "cancelled"
)

type LoginStatus struct {
	LoginID         string
	HomeID          string
	Mode            LoginMode
	State           LoginState
	VerificationURL string
	UserCode        string
	Email           string
	PlanType        string
	Error           string
}

type LoginTarget struct {
	HomeID           string
	HomeDir          string
	CanonicalHomeDir string
	StoreMode        string
}

type LoginManager struct {
	Client       *http.Client
	AuthBaseURL  string
	ClientID     string
	CallbackAddr string
	PollFloor    time.Duration

	mu       sync.Mutex
	sessions map[string]*loginSession
}

type loginSession struct {
	status    LoginStatus
	cancel    context.CancelFunc
	server    *http.Server
	updatedAt time.Time
}

func NewLoginManager(httpClient *http.Client) *LoginManager {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	return &LoginManager{
		Client:       httpClient,
		AuthBaseURL:  DefaultAuthBaseURL,
		ClientID:     OpenAIOAuthClientID,
		CallbackAddr: "127.0.0.1:1455",
		PollFloor:    time.Second,
		sessions:     map[string]*loginSession{},
	}
}

func (manager *LoginManager) Start(parentCtx context.Context, target LoginTarget, mode LoginMode) (LoginStatus, error) {
	manager.pruneExpired()
	switch mode {
	case LoginModeBrowserPKCE:
		return manager.startBrowserPKCE(parentCtx, target)
	case LoginModeDeviceCode:
		return manager.startDeviceCode(parentCtx, target)
	default:
		return LoginStatus{}, fmt.Errorf("unsupported login mode: %s", mode)
	}
}

func (manager *LoginManager) Status(loginID string) (LoginStatus, bool) {
	manager.mu.Lock()
	defer manager.mu.Unlock()
	session, exists := manager.sessions[loginID]
	if !exists {
		return LoginStatus{}, false
	}
	return session.status, true
}

func (manager *LoginManager) Cancel(loginID string) bool {
	manager.mu.Lock()
	session, exists := manager.sessions[loginID]
	if !exists {
		manager.mu.Unlock()
		return false
	}
	if session.status.State == LoginStatePending {
		session.status.State = LoginStateCancelled
		session.updatedAt = time.Now()
	}
	cancelFunc := session.cancel
	httpServer := session.server
	manager.mu.Unlock()

	if cancelFunc != nil {
		cancelFunc()
	}
	if httpServer != nil {
		shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), time.Second)
		defer shutdownCancel()
		_ = httpServer.Shutdown(shutdownCtx)
	}
	return true
}

func (manager *LoginManager) Close() {
	manager.mu.Lock()
	ids := make([]string, 0, len(manager.sessions))
	for loginID := range manager.sessions {
		ids = append(ids, loginID)
	}
	manager.mu.Unlock()
	for _, loginID := range ids {
		manager.Cancel(loginID)
	}
}

func (manager *LoginManager) startBrowserPKCE(parentCtx context.Context, target LoginTarget) (LoginStatus, error) {
	addr := manager.CallbackAddr
	if addr == "" {
		addr = "127.0.0.1:1455"
	}
	listener, err := listenCallback(addr)
	if err != nil {
		return LoginStatus{}, fmt.Errorf("failed to bind local OAuth callback %s: %w", addr, err)
	}
	actualAddr := listener.Addr().String()
	redirectURI := "http://" + actualAddr + "/auth/callback"
	if strings.HasSuffix(actualAddr, ":1455") {
		redirectURI = "http://localhost:1455/auth/callback"
	}
	verifier, challenge, err := generatePKCE()
	if err != nil {
		_ = listener.Close()
		return LoginStatus{}, err
	}
	stateToken, err := randomURLToken(24)
	if err != nil {
		_ = listener.Close()
		return LoginStatus{}, err
	}
	baseURL := strings.TrimRight(manager.AuthBaseURL, "/")
	if baseURL == "" {
		baseURL = DefaultAuthBaseURL
	}
	clientID := manager.ClientID
	if clientID == "" {
		clientID = OpenAIOAuthClientID
	}
	query := url.Values{
		"response_type":              {"code"},
		"client_id":                  {clientID},
		"redirect_uri":               {redirectURI},
		"scope":                      {"openid profile email offline_access"},
		"code_challenge":             {challenge},
		"code_challenge_method":      {"S256"},
		"id_token_add_organizations": {"true"},
		"codex_cli_simplified_flow":  {"true"},
		"state":                      {stateToken},
		"originator":                 {"codex_cli_rs"},
	}
	verificationURL := baseURL + "/oauth/authorize?" + query.Encode()
	loginID := uuid.NewString()
	flowCtx, cancelFunc := context.WithTimeout(parentCtx, 10*time.Minute)

	mux := http.NewServeMux()
	httpServer := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}

	status := LoginStatus{
		LoginID:         loginID,
		HomeID:          target.HomeID,
		Mode:            LoginModeBrowserPKCE,
		State:           LoginStatePending,
		VerificationURL: verificationURL,
	}
	manager.mu.Lock()
	manager.sessions[loginID] = &loginSession{
		status:    status,
		cancel:    cancelFunc,
		server:    httpServer,
		updatedAt: time.Now(),
	}
	manager.mu.Unlock()

	mux.HandleFunc("/cancel", func(writer http.ResponseWriter, req *http.Request) {
		writer.WriteHeader(http.StatusOK)
		_, _ = writer.Write([]byte("cancelled"))
		go manager.Cancel(loginID)
	})
	mux.HandleFunc("/auth/callback", func(writer http.ResponseWriter, req *http.Request) {
		gotState := req.URL.Query().Get("state")
		gotCode := req.URL.Query().Get("code")
		gotErr := req.URL.Query().Get("error")
		if gotErr != "" {
			desc := req.URL.Query().Get("error_description")
			manager.finishWithError(loginID, strings.TrimSpace(gotErr+" "+desc))
			writer.WriteHeader(http.StatusBadRequest)
			_, _ = writer.Write([]byte("ChatGPT sign-in failed. You may close this window."))
			go manager.shutdownServer(httpServer)
			return
		}
		if gotState != stateToken || gotCode == "" {
			writer.WriteHeader(http.StatusBadRequest)
			_, _ = writer.Write([]byte("Invalid sign-in callback parameters."))
			return
		}
		tokenResp, exchangeErr := manager.exchangeAuthCode(flowCtx, gotCode, verifier, redirectURI)
		if exchangeErr != nil {
			manager.finishWithError(loginID, exchangeErr.Error())
			writer.WriteHeader(http.StatusInternalServerError)
			_, _ = writer.Write([]byte("Failed to complete ChatGPT sign-in. You may close this window."))
			go manager.shutdownServer(httpServer)
			return
		}
		claims, saveErr := persistOAuthTokens(target, tokenResp)
		if saveErr != nil {
			manager.finishWithError(loginID, saveErr.Error())
			writer.WriteHeader(http.StatusInternalServerError)
			_, _ = writer.Write([]byte("Failed to persist Codex credentials."))
			go manager.shutdownServer(httpServer)
			return
		}
		manager.finishSuccess(loginID, claims)
		writer.Header().Set("Content-Type", "text/html; charset=utf-8")
		writer.WriteHeader(http.StatusOK)
		_, _ = writer.Write([]byte("<html><body><h3>Codex sign-in complete</h3><p>You can close this tab and return to LiyanLabs.</p></body></html>"))
		go manager.shutdownServer(httpServer)
	})

	go func() {
		defer cancelFunc()
		serveErr := httpServer.Serve(listener)
		if serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
			manager.finishWithError(loginID, serveErr.Error())
		}
	}()
	go func() {
		<-flowCtx.Done()
		manager.mu.Lock()
		session, exists := manager.sessions[loginID]
		if exists && session.status.State == LoginStatePending {
			if errors.Is(flowCtx.Err(), context.DeadlineExceeded) {
				session.status.State = LoginStateFailed
				session.status.Error = "browser sign-in timed out"
			} else {
				session.status.State = LoginStateCancelled
			}
			session.updatedAt = time.Now()
		}
		manager.mu.Unlock()
		manager.shutdownServer(httpServer)
	}()
	return status, nil
}

func (manager *LoginManager) startDeviceCode(parentCtx context.Context, target LoginTarget) (LoginStatus, error) {
	baseURL := strings.TrimRight(manager.AuthBaseURL, "/")
	if baseURL == "" {
		baseURL = DefaultAuthBaseURL
	}
	clientID := manager.ClientID
	if clientID == "" {
		clientID = OpenAIOAuthClientID
	}
	reqBody, err := json.Marshal(map[string]string{"client_id": clientID})
	if err != nil {
		return LoginStatus{}, err
	}
	req, err := http.NewRequestWithContext(parentCtx, http.MethodPost, baseURL+"/api/accounts/deviceauth/usercode", bytes.NewReader(reqBody))
	if err != nil {
		return LoginStatus{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	resp, err := manager.httpClient().Do(req)
	if err != nil {
		return LoginStatus{}, err
	}
	defer resp.Body.Close()
	rawBody, err := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
	if err != nil {
		return LoginStatus{}, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return LoginStatus{}, fmt.Errorf("device code request failed with HTTP %d", resp.StatusCode)
	}
	var parsed struct {
		DeviceAuthID string          `json:"device_auth_id"`
		UserCode     string          `json:"user_code"`
		UserCodeAlt  string          `json:"usercode"`
		Interval     json.RawMessage `json:"interval"`
	}
	if err := json.Unmarshal(rawBody, &parsed); err != nil {
		return LoginStatus{}, err
	}
	userCode := strings.TrimSpace(parsed.UserCode)
	if userCode == "" {
		userCode = strings.TrimSpace(parsed.UserCodeAlt)
	}
	if parsed.DeviceAuthID == "" || userCode == "" {
		return LoginStatus{}, errors.New("device code endpoint returned incomplete response")
	}
	interval := parseDeviceInterval(parsed.Interval, manager.PollFloor)
	verificationURL := baseURL + "/codex/device"
	loginID := uuid.NewString()
	flowCtx, cancelFunc := context.WithTimeout(context.Background(), 15*time.Minute)

	status := LoginStatus{
		LoginID:         loginID,
		HomeID:          target.HomeID,
		Mode:            LoginModeDeviceCode,
		State:           LoginStatePending,
		VerificationURL: verificationURL,
		UserCode:        userCode,
	}
	manager.mu.Lock()
	manager.sessions[loginID] = &loginSession{
		status:    status,
		cancel:    cancelFunc,
		updatedAt: time.Now(),
	}
	manager.mu.Unlock()

	go manager.pollDeviceCode(flowCtx, loginID, target, baseURL, parsed.DeviceAuthID, userCode, interval)
	return status, nil
}

func (manager *LoginManager) pollDeviceCode(
	ctx context.Context,
	loginID string,
	target LoginTarget,
	baseURL string,
	deviceAuthID string,
	userCode string,
	interval time.Duration,
) {
	timer := time.NewTimer(interval)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			manager.mu.Lock()
			if session, exists := manager.sessions[loginID]; exists && session.status.State == LoginStatePending {
				if errors.Is(ctx.Err(), context.DeadlineExceeded) {
					session.status.State = LoginStateFailed
					session.status.Error = "device code login timed out"
				} else {
					session.status.State = LoginStateCancelled
				}
				session.updatedAt = time.Now()
			}
			manager.mu.Unlock()
			return
		case <-timer.C:
			pollBody, _ := json.Marshal(map[string]string{
				"device_auth_id": deviceAuthID,
				"user_code":      userCode,
			})
			req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/api/accounts/deviceauth/token", bytes.NewReader(pollBody))
			if err != nil {
				manager.finishWithError(loginID, err.Error())
				return
			}
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Accept", "application/json")
			resp, err := manager.httpClient().Do(req)
			if err != nil {
				timer.Reset(interval)
				continue
			}
			rawBody, _ := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
			_ = resp.Body.Close()
			if resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusNotFound {
				timer.Reset(interval)
				continue
			}
			if resp.StatusCode < 200 || resp.StatusCode >= 300 {
				manager.finishWithError(loginID, fmt.Sprintf("device code verification failed with HTTP %d", resp.StatusCode))
				return
			}
			var codeResp struct {
				AuthorizationCode string `json:"authorization_code"`
				CodeVerifier      string `json:"code_verifier"`
			}
			if err := json.Unmarshal(rawBody, &codeResp); err != nil || codeResp.AuthorizationCode == "" || codeResp.CodeVerifier == "" {
				manager.finishWithError(loginID, "device code token response was invalid")
				return
			}
			redirectURI := baseURL + "/deviceauth/callback"
			tokenResp, err := manager.exchangeAuthCode(ctx, codeResp.AuthorizationCode, codeResp.CodeVerifier, redirectURI)
			if err != nil {
				manager.finishWithError(loginID, err.Error())
				return
			}
			claims, err := persistOAuthTokens(target, tokenResp)
			if err != nil {
				manager.finishWithError(loginID, err.Error())
				return
			}
			manager.finishSuccess(loginID, claims)
			return
		}
	}
}

func (manager *LoginManager) exchangeAuthCode(
	ctx context.Context,
	code string,
	codeVerifier string,
	redirectURI string,
) (oauthTokenResponse, error) {
	baseURL := strings.TrimRight(manager.AuthBaseURL, "/")
	if baseURL == "" {
		baseURL = DefaultAuthBaseURL
	}
	clientID := manager.ClientID
	if clientID == "" {
		clientID = OpenAIOAuthClientID
	}
	form := url.Values{
		"grant_type":    {"authorization_code"},
		"code":          {code},
		"redirect_uri":  {redirectURI},
		"client_id":     {clientID},
		"code_verifier": {codeVerifier},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/oauth/token", strings.NewReader(form.Encode()))
	if err != nil {
		return oauthTokenResponse{}, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")

	resp, err := manager.httpClient().Do(req)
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
	if resp.StatusCode < 200 || resp.StatusCode >= 300 || parsed.AccessToken == "" {
		return oauthTokenResponse{}, errors.New(extractOAuthError(rawBody, parsed, resp.StatusCode))
	}
	return parsed, nil
}

func persistOAuthTokens(target LoginTarget, tokenResp oauthTokenResponse) (JWTClaims, error) {
	claims := ParseJWTClaims(tokenResp.IDToken, tokenResp.AccessToken)
	doc := AuthFile{
		AuthMode: "chatgpt",
		Tokens: &TokenSet{
			IDToken:      tokenResp.IDToken,
			AccessToken:  tokenResp.AccessToken,
			RefreshToken: tokenResp.RefreshToken,
			AccountID:    claims.AccountID,
		},
		LastRefresh: time.Now().UTC().Format(time.RFC3339),
	}
	err := WithAuthLock(target.HomeDir, 8*time.Second, func() error {
		return SaveCredentials(target.HomeDir, target.CanonicalHomeDir, target.StoreMode, doc)
	})
	return claims, err
}

func listenCallback(addr string) (net.Listener, error) {
	listener, err := net.Listen("tcp", addr)
	if err == nil {
		return listener, nil
	}
	cancelClient := &http.Client{Timeout: 600 * time.Millisecond}
	if resp, reqErr := cancelClient.Get("http://" + addr + "/cancel"); reqErr == nil {
		_ = resp.Body.Close()
	}
	for attempt := 0; attempt < 10; attempt++ {
		time.Sleep(80 * time.Millisecond)
		listener, err = net.Listen("tcp", addr)
		if err == nil {
			return listener, nil
		}
	}
	return nil, err
}

func (manager *LoginManager) finishSuccess(loginID string, claims JWTClaims) {
	manager.mu.Lock()
	defer manager.mu.Unlock()
	session, exists := manager.sessions[loginID]
	if !exists || session.status.State != LoginStatePending {
		return
	}
	session.status.State = LoginStateCompleted
	session.status.Email = claims.Email
	session.status.PlanType = claims.PlanType
	session.updatedAt = time.Now()
}

func (manager *LoginManager) finishWithError(loginID string, message string) {
	manager.mu.Lock()
	defer manager.mu.Unlock()
	session, exists := manager.sessions[loginID]
	if !exists || session.status.State != LoginStatePending {
		return
	}
	session.status.State = LoginStateFailed
	session.status.Error = strings.TrimSpace(message)
	session.updatedAt = time.Now()
}

func (manager *LoginManager) shutdownServer(httpServer *http.Server) {
	if httpServer == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	_ = httpServer.Shutdown(ctx)
}

func (manager *LoginManager) httpClient() *http.Client {
	if manager.Client != nil {
		return manager.Client
	}
	return &http.Client{Timeout: 15 * time.Second}
}

func (manager *LoginManager) pruneExpired() {
	manager.mu.Lock()
	defer manager.mu.Unlock()
	cutoff := time.Now().Add(-30 * time.Minute)
	for loginID, session := range manager.sessions {
		if session.status.State != LoginStatePending && session.updatedAt.Before(cutoff) {
			delete(manager.sessions, loginID)
		}
	}
}

func generatePKCE() (string, string, error) {
	verifier, err := randomURLToken(32)
	if err != nil {
		return "", "", err
	}
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])
	return verifier, challenge, nil
}

func randomURLToken(numBytes int) (string, error) {
	buf := make([]byte, numBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

func parseDeviceInterval(raw json.RawMessage, floor time.Duration) time.Duration {
	if floor <= 0 {
		floor = time.Second
	}
	seconds := int64(5)
	trimmed := strings.TrimSpace(string(raw))
	if trimmed != "" {
		if strings.HasPrefix(trimmed, "\"") {
			var text string
			if json.Unmarshal(raw, &text) == nil {
				if parsed, err := strconv.ParseInt(strings.TrimSpace(text), 10, 64); err == nil && parsed > 0 {
					seconds = parsed
				}
			}
		} else if parsed, err := strconv.ParseInt(trimmed, 10, 64); err == nil && parsed > 0 {
			seconds = parsed
		}
	}
	duration := time.Duration(seconds) * time.Second
	if duration < floor {
		return floor
	}
	return duration
}
