package auth

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func makeTestJWT(claims map[string]any) string {
	header := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`))
	payloadBytes, _ := json.Marshal(claims)
	payload := base64.RawURLEncoding.EncodeToString(payloadBytes)
	return header + "." + payload + ".sig"
}

func TestParseJWTClaimsAndStoreRoundTrip(tester *testing.T) {
	homeDir := tester.TempDir()
	expiry := time.Now().Add(2 * time.Hour).UTC().Truncate(time.Second)
	idToken := makeTestJWT(map[string]any{
		"email": "dev@liyanlabs.com",
		"exp":   expiry.Unix(),
		"https://api.openai.com/auth": map[string]any{
			"chatgpt_account_id":                "acct-123",
			"chatgpt_plan_type":                 "pro",
			"chatgpt_subscription_active_until": "2027-01-01T00:00:00Z",
			"organizations": []any{
				map[string]any{"title": "Liyan Research", "is_default": true},
			},
		},
	})
	err := SaveCredentials(homeDir, homeDir, "file", AuthFile{
		AuthMode: "chatgpt",
		Tokens: &TokenSet{
			IDToken:      idToken,
			AccessToken:  idToken,
			RefreshToken: "rt-initial",
			AccountID:    "acct-123",
		},
	})
	if err != nil {
		tester.Fatalf("save credentials: %v", err)
	}
	loaded, err := LoadCredentials(homeDir, homeDir, "file")
	if err != nil {
		tester.Fatalf("load credentials: %v", err)
	}
	if loaded.Mode != AuthModeChatGPT || loaded.AccountID != "acct-123" || loaded.Claims.Email != "dev@liyanlabs.com" || loaded.Claims.PlanType != "pro" || loaded.Claims.WorkspaceName != "Liyan Research" {
		tester.Fatalf("unexpected loaded credentials: %+v", loaded)
	}
}

func TestRefresherRotatesAndPersistsTokens(tester *testing.T) {
	homeDir := tester.TempDir()
	expiredToken := makeTestJWT(map[string]any{
		"email": "user@liyanlabs.com",
		"exp":   time.Now().Add(-10 * time.Minute).Unix(),
		"https://api.openai.com/auth": map[string]any{
			"chatgpt_account_id": "acct-999",
			"chatgpt_plan_type":  "plus",
		},
	})
	freshToken := makeTestJWT(map[string]any{
		"email": "user@liyanlabs.com",
		"exp":   time.Now().Add(4 * time.Hour).Unix(),
		"https://api.openai.com/auth": map[string]any{
			"chatgpt_account_id": "acct-999",
			"chatgpt_plan_type":  "plus",
		},
	})
	if err := SaveCredentials(homeDir, homeDir, "file", AuthFile{
		AuthMode: "chatgpt",
		Tokens: &TokenSet{
			IDToken:      expiredToken,
			AccessToken:  expiredToken,
			RefreshToken: "rt-old",
		},
	}); err != nil {
		tester.Fatalf("seed auth: %v", err)
	}

	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, req *http.Request) {
		if req.URL.Path != "/oauth/token" {
			writer.WriteHeader(http.StatusNotFound)
			return
		}
		_ = json.NewEncoder(writer).Encode(map[string]any{
			"access_token":  freshToken,
			"refresh_token": "rt-rotated",
			"id_token":      freshToken,
		})
	}))
	defer server.Close()

	refresher := NewRefresher(server.Client())
	refresher.AuthBaseURL = server.URL
	creds, err := refresher.EnsureFresh(context.Background(), homeDir, homeDir, "file", false)
	if err != nil {
		tester.Fatalf("ensure fresh: %v", err)
	}
	if creds.AccessToken != freshToken || creds.RefreshToken != "rt-rotated" {
		tester.Fatalf("expected rotated tokens, got %+v", creds)
	}
	reloaded, err := LoadCredentials(homeDir, homeDir, "file")
	if err != nil || reloaded.RefreshToken != "rt-rotated" {
		tester.Fatalf("expected persisted rotated token, got %+v err=%v", reloaded, err)
	}
}

func TestBrowserPKCEAndDeviceCodeFlows(tester *testing.T) {
	freshJWT := makeTestJWT(map[string]any{
		"email": "oauth@liyanlabs.com",
		"exp":   time.Now().Add(time.Hour).Unix(),
		"https://api.openai.com/auth": map[string]any{
			"chatgpt_account_id": "acct-oauth",
			"chatgpt_plan_type":  "team",
		},
	})
	var pollCount atomic.Int32
	oauthServer := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, req *http.Request) {
		switch req.URL.Path {
		case "/oauth/token":
			_ = json.NewEncoder(writer).Encode(map[string]any{
				"access_token":  freshJWT,
				"refresh_token": "rt-oauth",
				"id_token":      freshJWT,
			})
		case "/api/accounts/deviceauth/usercode":
			_ = json.NewEncoder(writer).Encode(map[string]any{
				"device_auth_id": "dev-auth-1",
				"user_code":      "ABCD-1234",
				"interval":       "1",
			})
		case "/api/accounts/deviceauth/token":
			if pollCount.Add(1) == 1 {
				writer.WriteHeader(http.StatusForbidden)
				return
			}
			_ = json.NewEncoder(writer).Encode(map[string]any{
				"authorization_code": "code-dev-1",
				"code_verifier":      "verifier-dev-1",
			})
		default:
			writer.WriteHeader(http.StatusNotFound)
		}
	}))
	defer oauthServer.Close()

	pkceHome := tester.TempDir()
	manager := NewLoginManager(oauthServer.Client())
	manager.AuthBaseURL = oauthServer.URL
	manager.CallbackAddr = "127.0.0.1:0"
	manager.PollFloor = 20 * time.Millisecond
	defer manager.Close()

	pkceStatus, err := manager.Start(context.Background(), LoginTarget{
		HomeID:           "default",
		HomeDir:          pkceHome,
		CanonicalHomeDir: pkceHome,
		StoreMode:        "file",
	}, LoginModeBrowserPKCE)
	if err != nil {
		tester.Fatalf("start pkce: %v", err)
	}
	parsedAuthURL, err := url.Parse(pkceStatus.VerificationURL)
	if err != nil {
		tester.Fatalf("parse verification url: %v", err)
	}
	redirectURI := parsedAuthURL.Query().Get("redirect_uri")
	stateParam := parsedAuthURL.Query().Get("state")
	callbackResp, err := http.Get(redirectURI + "?code=auth-code-1&state=" + url.QueryEscape(stateParam))
	if err != nil {
		tester.Fatalf("invoke pkce callback: %v", err)
	}
	_ = callbackResp.Body.Close()

	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		status, ok := manager.Status(pkceStatus.LoginID)
		if ok && status.State == LoginStateCompleted {
			if status.Email != "oauth@liyanlabs.com" || status.PlanType != "team" {
				tester.Fatalf("unexpected pkce completion: %+v", status)
			}
			break
		}
		time.Sleep(25 * time.Millisecond)
	}
	finalPKCE, _ := manager.Status(pkceStatus.LoginID)
	if finalPKCE.State != LoginStateCompleted {
		tester.Fatalf("pkce flow did not complete: %+v", finalPKCE)
	}

	deviceHome := tester.TempDir()
	deviceStatus, err := manager.Start(context.Background(), LoginTarget{
		HomeID:           "profile:device",
		HomeDir:          deviceHome,
		CanonicalHomeDir: deviceHome,
		StoreMode:        "file",
	}, LoginModeDeviceCode)
	if err != nil {
		tester.Fatalf("start device code: %v", err)
	}
	if deviceStatus.UserCode != "ABCD-1234" || !strings.HasSuffix(deviceStatus.VerificationURL, "/codex/device") {
		tester.Fatalf("unexpected device code status: %+v", deviceStatus)
	}
	deadline = time.Now().Add(4 * time.Second)
	for time.Now().Before(deadline) {
		status, ok := manager.Status(deviceStatus.LoginID)
		if ok && status.State == LoginStateCompleted {
			break
		}
		time.Sleep(30 * time.Millisecond)
	}
	finalDevice, _ := manager.Status(deviceStatus.LoginID)
	if finalDevice.State != LoginStateCompleted {
		tester.Fatalf("device code flow did not complete: %+v", finalDevice)
	}
}
