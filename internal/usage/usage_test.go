package usage

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/auth"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
)

func TestWHAMFetchAndHeldDetectionAndResetConsume(tester *testing.T) {
	var consumeBody map[string]string
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, req *http.Request) {
		if req.Header.Get("originator") != "codex_cli_rs" {
			writer.WriteHeader(http.StatusBadRequest)
			return
		}
		switch req.URL.Path {
		case "/wham/usage":
			_ = json.NewEncoder(writer).Encode(map[string]any{
				"plan_type":      "pro",
				"workspace_name": "Liyan",
				"rate_limit": map[string]any{
					"allowed":       false,
					"limit_reached": true,
					"primary_window": map[string]any{
						"used_percent":         100,
						"limit_window_seconds": 18000,
						"reset_after_seconds":  900,
					},
				},
				"credits": map[string]any{
					"has_credits":           false,
					"unlimited":             false,
					"overage_limit_reached": true,
					"balance":               "0.00",
				},
				"model_usage": map[string]any{
					"gpt-5.4": map[string]any{"available": false, "credits_would_enable": true},
				},
			})
		case "/wham/rate-limit-reset-credits":
			_ = json.NewEncoder(writer).Encode(map[string]any{
				"available_count":            1,
				"applicable_available_count": 1,
				"credits": []any{
					map[string]any{"id": "cred-1", "reset_type": "primary", "status": "available"},
				},
			})
		case "/wham/rate-limit-reset-credits/consume":
			_ = json.NewDecoder(req.Body).Decode(&consumeBody)
			_ = json.NewEncoder(writer).Encode(map[string]any{
				"code":          "ok",
				"windows_reset": []string{"primary"},
			})
		default:
			writer.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()

	client := NewClient(server.Client(), "0.174.0")
	client.BaseURL = server.URL
	creds := auth.Credentials{
		Mode:        auth.AuthModeChatGPT,
		AccessToken: "token-abc",
		AccountID:   "acct-1",
	}
	snapshot, err := client.FetchUsage(context.Background(), "default", creds, true)
	if err != nil {
		tester.Fatalf("fetch usage: %v", err)
	}
	if !snapshot.CodexHeld || snapshot.HoldReason != "rate_limit_reached" {
		tester.Fatalf("expected codexHeld=true, got %+v", snapshot)
	}
	if snapshot.RateLimits == nil || snapshot.RateLimits.Primary == nil || snapshot.RateLimits.Primary.WindowMinutes != 300 {
		tester.Fatalf("unexpected rate limits: %+v", snapshot.RateLimits)
	}
	if snapshot.ResetCredits == nil || snapshot.ResetCredits.AvailableCount != 1 || len(snapshot.ResetCredits.Credits) != 1 {
		tester.Fatalf("unexpected reset credits: %+v", snapshot.ResetCredits)
	}
	consumeRes, err := client.ConsumeResetCredit(context.Background(), "default", creds, "cred-1")
	if err != nil {
		tester.Fatalf("consume credit: %v", err)
	}
	if consumeRes.Code != "ok" || len(consumeRes.WindowsReset) != 1 || consumeBody["redeem_request_id"] == "" || consumeBody["credit_id"] != "cred-1" {
		tester.Fatalf("unexpected consume result: %+v body=%+v", consumeRes, consumeBody)
	}
}

func TestMagpieCoexistenceReadsQuotasJSON(tester *testing.T) {
	tempUser := tester.TempDir()
	magpieDir := filepath.Join(tempUser, ".config", "magpie")
	if err := os.MkdirAll(magpieDir, 0o755); err != nil {
		tester.Fatalf("mkdir magpie: %v", err)
	}
	quotasPayload := `{"acct-7":{"updated_at":"2026-12-21T08:00:00Z","usage":{"plan_type":"pro","rate_limit":{"allowed":true,"primary_window":{"used_percent":42,"limit_window_seconds":18000}}}}}`
	if err := os.WriteFile(filepath.Join(magpieDir, "quotas.json"), []byte(quotasPayload), 0o600); err != nil {
		tester.Fatalf("write quotas.json: %v", err)
	}
	env := discovery.EnvSnapshot{HomeDir: tempUser}
	home := discovery.Home{
		HomeID:         "default",
		MagpieDetected: true,
	}
	magpieStatus, fallback := InspectMagpie(context.Background(), home, env, "acct-7")
	if !magpieStatus.Detected || magpieStatus.QuotaSyncedAt != "2026-12-21T08:00:00Z" {
		tester.Fatalf("unexpected magpie status: %+v", magpieStatus)
	}
	if fallback == nil || fallback.RateLimits == nil || fallback.RateLimits.Primary.UsedPercent != 42 {
		tester.Fatalf("unexpected fallback snapshot: %+v", fallback)
	}
}
