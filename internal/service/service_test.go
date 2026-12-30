package service

import (
	"bufio"
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/appserver"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/auth"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
)

func TestHelperServiceFakeAppServer(tester *testing.T) {
	if os.Getenv("CODEX_SERVICE_FAKE_APP_SERVER") != "1" {
		return
	}
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 0, 64<<10), 2<<20)
	encoder := json.NewEncoder(os.Stdout)
	for scanner.Scan() {
		var msg map[string]any
		if json.Unmarshal(scanner.Bytes(), &msg) != nil {
			continue
		}
		method, _ := msg["method"].(string)
		reqID := msg["id"]
		paramsMap, _ := msg["params"].(map[string]any)
		switch method {
		case "initialize":
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{"userAgent": "fake"}})
		case "thread/start":
			if sandboxVal, ok := paramsMap["sandbox"].(string); ok && sandboxVal != "read-only" && sandboxVal != "workspace-write" && sandboxVal != "danger-full-access" {
				_ = encoder.Encode(map[string]any{"id": reqID, "error": map[string]any{"code": -32600, "message": "invalid sandbox mode: " + sandboxVal}})
				continue
			}
			cwd, _ := paramsMap["cwd"].(string)
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{"thread": map[string]any{"id": "thr-live", "cwd": cwd}}})
		case "thread/resume":
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{"thread": map[string]any{"id": paramsMap["threadId"]}}})
		case "thread/fork":
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{"thread": map[string]any{"id": "thr-forked"}}})
		case "thread/name/set", "thread/archive", "thread/unarchive", "thread/delete", "turn/steer", "turn/interrupt":
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{}})
		case "turn/start":
			if policyMap, ok := paramsMap["sandboxPolicy"].(map[string]any); ok {
				policyType, _ := policyMap["type"].(string)
				if policyType != "readOnly" && policyType != "workspaceWrite" && policyType != "dangerFullAccess" && policyType != "externalSandbox" {
					_ = encoder.Encode(map[string]any{"id": reqID, "error": map[string]any{"code": -32600, "message": "invalid sandboxPolicy type: " + policyType}})
					continue
				}
			}
			threadID, _ := paramsMap["threadId"].(string)
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{"turn": map[string]any{"id": "turn-live"}}})
			_ = encoder.Encode(map[string]any{"method": "turn/started", "params": map[string]any{"threadId": threadID, "turn": map[string]any{"id": "turn-live"}}})
			_ = encoder.Encode(map[string]any{"method": "item/agentMessage/delta", "params": map[string]any{"threadId": threadID, "itemId": "m-1", "delta": "working..."}})
			_ = encoder.Encode(map[string]any{"id": 77, "method": "item/commandExecution/requestApproval", "params": map[string]any{"threadId": threadID, "turnId": "turn-live", "command": "ls"}})
		case "":
			if idNum, ok := reqID.(float64); ok && int64(idNum) == 77 {
				_ = encoder.Encode(map[string]any{"method": "turn/completed", "params": map[string]any{"threadId": "thr-live", "turn": map[string]any{"id": "turn-live", "status": "completed"}}})
			}
		}
	}
	os.Exit(0)
}

func makeServiceJWT(email string, plan string) string {
	header := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none"}`))
	payload, _ := json.Marshal(map[string]any{
		"email": email,
		"exp":   time.Now().Add(2 * time.Hour).Unix(),
		"https://api.openai.com/auth": map[string]any{
			"chatgpt_account_id": "acct-svc",
			"chatgpt_plan_type":  plan,
		},
	})
	return header + "." + base64.RawURLEncoding.EncodeToString(payload) + ".sig"
}

func TestServiceAll18ToolsEndToEnd(tester *testing.T) {
	tester.Setenv("CODEX_SERVICE_FAKE_APP_SERVER", "1")
	fakeUser := tester.TempDir()
	homeDir := filepath.Join(fakeUser, ".codex")
	sessDir := filepath.Join(homeDir, "sessions", "2026", "12", "21")
	if err := os.MkdirAll(sessDir, 0o755); err != nil {
		tester.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(homeDir, "config.toml"), []byte("model = \"gpt-5.4\"\nmodel_reasoning_effort = \"high\"\n"), 0o600); err != nil {
		tester.Fatalf("write config: %v", err)
	}
	token := makeServiceJWT("svc@liyanlabs.com", "pro")
	if err := auth.SaveCredentials(homeDir, homeDir, "file", auth.AuthFile{
		AuthMode: "chatgpt",
		Tokens:   &auth.TokenSet{IDToken: token, AccessToken: token, RefreshToken: "rt-1", AccountID: "acct-svc"},
	}); err != nil {
		tester.Fatalf("save auth: %v", err)
	}
	rolloutPath := filepath.Join(sessDir, "rollout-2026-12-21T10-00-00-thr-seed.jsonl")
	seedRollout := `{"timestamp":"2026-12-21T10:00:00Z","type":"session_meta","payload":{"id":"thr-seed","cwd":"/workspace/app","model":"gpt-5.4","model_provider":"openai"}}` + "\n" +
		`{"timestamp":"2026-12-21T10:00:01Z","type":"event_msg","payload":{"type":"user_message","message":"Seed prompt"}}` + "\n" +
		`{"timestamp":"2026-12-21T10:00:02Z","type":"event_msg","payload":{"type":"agent_message","message":"Seed answer"}}` + "\n"
	if err := os.WriteFile(rolloutPath, []byte(seedRollout), 0o600); err != nil {
		tester.Fatalf("write seed rollout: %v", err)
	}

	apiServer := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, req *http.Request) {
		switch req.URL.Path {
		case "/wham/usage":
			_ = json.NewEncoder(writer).Encode(map[string]any{
				"plan_type": "pro",
				"rate_limit": map[string]any{
					"allowed":        true,
					"primary_window": map[string]any{"used_percent": 15, "limit_window_seconds": 18000},
				},
			})
		case "/wham/rate-limit-reset-credits":
			_ = json.NewEncoder(writer).Encode(map[string]any{
				"available_count": 1,
				"credits":         []any{map[string]any{"id": "credit-9", "reset_type": "primary", "status": "available"}},
			})
		case "/wham/rate-limit-reset-credits/consume":
			_ = json.NewEncoder(writer).Encode(map[string]any{"code": "ok", "windows_reset": []string{"primary"}})
		case "/api/accounts/deviceauth/usercode":
			_ = json.NewEncoder(writer).Encode(map[string]any{"device_auth_id": "d1", "user_code": "WXYZ-99", "interval": "5"})
		default:
			writer.WriteHeader(http.StatusNotFound)
		}
	}))
	defer apiServer.Close()

	env := discovery.EnvSnapshot{HomeDir: fakeUser, CodexHomeEnv: homeDir}
	svc := New(Options{Env: &env, HTTPClient: apiServer.Client()})
	defer svc.Close()
	svc.SetUsageBaseURLForTesting(apiServer.URL)
	svc.SetAuthBaseURLForTesting(apiServer.URL, "127.0.0.1:0")

	exePath, _ := os.Executable()
	fakePool := appserver.NewPool(nil, env)
	fakePool.SpawnFunc = func(ctx context.Context, home discovery.Home) (*appserver.Client, error) {
		return appserver.SpawnClient(ctx, exePath, home, env, "-test.run=TestHelperServiceFakeAppServer")
	}
	svc.SetPoolForTesting(fakePool)

	ctx := context.Background()
	overviewRaw, err := svc.Dispatch(ctx, "codex.overview", json.RawMessage(`{}`), CallContext{})
	if err != nil {
		tester.Fatalf("overview: %v", err)
	}
	overviewJSON, _ := json.Marshal(overviewRaw)
	if strings.Contains(string(overviewJSON), "rt-1") || strings.Contains(string(overviewJSON), token) {
		tester.Fatalf("overview leaked credentials")
	}

	if _, err := svc.Dispatch(ctx, "codex.account.status", json.RawMessage(`{"refresh":true}`), CallContext{}); err != nil {
		tester.Fatalf("account.status: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.models.list", json.RawMessage(`{}`), CallContext{}); err != nil {
		tester.Fatalf("models.list: %v", err)
	}
	threadsRes, err := svc.Dispatch(ctx, "codex.threads.list", json.RawMessage(`{"limit":10}`), CallContext{})
	if err != nil || len(threadsRes.(ThreadsListDTO).Threads) != 1 {
		tester.Fatalf("threads.list: %+v err=%v", threadsRes, err)
	}
	if _, err := svc.Dispatch(ctx, "codex.thread.read", json.RawMessage(`{"threadId":"thr-seed"}`), CallContext{}); err != nil {
		tester.Fatalf("thread.read: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.task.status", json.RawMessage(`{"threadId":"thr-seed"}`), CallContext{}); err != nil {
		tester.Fatalf("task.status: %v", err)
	}

	startRes, err := svc.Dispatch(ctx, "codex.thread.start", json.RawMessage(`{"prompt":"hello","sandbox":"read-only","approvalPolicy":"never"}`), CallContext{WorkspaceWorkdir: "/workspace/default"})
	if err != nil || startRes.(TurnStartResultDTO).ThreadID != "thr-live" {
		tester.Fatalf("thread.start: %+v err=%v", startRes, err)
	}

	var approvalID string
	deadline := time.Now().Add(4 * time.Second)
	for time.Now().Before(deadline) {
		pollRes, pollErr := svc.Dispatch(ctx, "codex.turn.poll", json.RawMessage(`{"threadId":"thr-live","afterCursor":0}`), CallContext{})
		if pollErr != nil {
			tester.Fatalf("turn.poll: %v", pollErr)
		}
		dto := pollRes.(TurnPollDTO)
		if len(dto.PendingApprovals) == 1 {
			approvalID = dto.PendingApprovals[0].ApprovalID
			break
		}
		time.Sleep(25 * time.Millisecond)
	}
	if approvalID == "" {
		tester.Fatalf("expected approval from live turn")
	}
	if _, err := svc.Dispatch(ctx, "codex.turn.steer", json.RawMessage(`{"threadId":"thr-live","turnId":"turn-live","prompt":"steer"}`), CallContext{}); err != nil {
		tester.Fatalf("turn.steer: %v", err)
	}
	respondArgs, _ := json.Marshal(map[string]any{"threadId": "thr-live", "approvalId": approvalID, "decision": "accept"})
	if _, err := svc.Dispatch(ctx, "codex.approval.respond", respondArgs, CallContext{}); err != nil {
		tester.Fatalf("approval.respond: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.turn.send", json.RawMessage(`{"threadId":"thr-seed","prompt":"follow up"}`), CallContext{}); err != nil {
		tester.Fatalf("turn.send: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.turn.interrupt", json.RawMessage(`{"threadId":"thr-seed"}`), CallContext{}); err != nil {
		tester.Fatalf("turn.interrupt: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.thread.manage", json.RawMessage(`{"threadId":"thr-seed","action":"rename","name":"New Name"}`), CallContext{}); err != nil {
		tester.Fatalf("thread.manage rename: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.thread.manage", json.RawMessage(`{"threadId":"thr-seed","action":"fork"}`), CallContext{}); err != nil {
		tester.Fatalf("thread.manage fork: %v", err)
	}
	loginRes, err := svc.Dispatch(ctx, "codex.auth.login_start", json.RawMessage(`{"mode":"device_code"}`), CallContext{})
	if err != nil {
		tester.Fatalf("auth.login_start: %v", err)
	}
	loginID := loginRes.(AuthLoginStateDTO).LoginID
	statusArgs, _ := json.Marshal(map[string]any{"loginId": loginID})
	if _, err := svc.Dispatch(ctx, "codex.auth.login_status", statusArgs, CallContext{}); err != nil {
		tester.Fatalf("auth.login_status: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.auth.login_cancel", statusArgs, CallContext{}); err != nil {
		tester.Fatalf("auth.login_cancel: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.quota.reset_consume", json.RawMessage(`{"creditId":"credit-9"}`), CallContext{}); err != nil {
		tester.Fatalf("quota.reset_consume: %v", err)
	}
	if _, err := svc.Dispatch(ctx, "codex.thread.delete", json.RawMessage(`{"threadId":"thr-seed"}`), CallContext{}); err != nil {
		tester.Fatalf("thread.delete: %v", err)
	}
}

func TestBoundTurnPollCapsUnder220KiB(tester *testing.T) {
	bigText := strings.Repeat("A", 30<<10)
	events := make([]PollEventDTO, 0, 12)
	for idx := 1; idx <= 12; idx++ {
		events = append(events, PollEventDTO{Cursor: int64(idx), Type: "agent_delta", Text: bigText})
	}
	bounded := BoundTurnPollDTO(TurnPollDTO{
		HomeID:   "default",
		ThreadID: "thr-big",
		State:    "running",
		Cursor:   12,
		Events:   events,
	})
	raw, _ := json.Marshal(bounded)
	if len(raw) > MaxPayloadBytes {
		tester.Fatalf("expected payload <= %d, got %d", MaxPayloadBytes, len(raw))
	}
	if bounded.Truncated == nil || !*bounded.Truncated {
		tester.Fatalf("expected truncated=true")
	}
}

func TestSandboxAndApprovalWireMappings(tester *testing.T) {
	if got := mapSandboxMode("read-only"); got != "read-only" {
		tester.Fatalf("expected read-only, got %q", got)
	}
	if got := mapSandboxMode("workspaceWrite"); got != "workspace-write" {
		tester.Fatalf("expected workspace-write, got %q", got)
	}
	if got := mapSandboxMode("danger-full-access"); got != "danger-full-access" {
		tester.Fatalf("expected danger-full-access, got %q", got)
	}
	if got := mapSandboxMode("invalid"); got != "" {
		tester.Fatalf("expected empty sandbox mode for invalid input, got %q", got)
	}

	turnParams := buildTurnStartParams("thr-1", "hi", "gpt-5.4", "high", "read-only", "never")
	policyMap, ok := turnParams["sandboxPolicy"].(map[string]any)
	if !ok || policyMap["type"] != "readOnly" {
		tester.Fatalf("expected sandboxPolicy.type=readOnly, got %#v", turnParams["sandboxPolicy"])
	}
	if turnParams["approvalPolicy"] != "never" {
		tester.Fatalf("expected approvalPolicy=never, got %#v", turnParams["approvalPolicy"])
	}
	if got := mapSandboxPolicy("workspace-write")["type"]; got != "workspaceWrite" {
		tester.Fatalf("expected workspaceWrite, got %#v", got)
	}
	if got := mapSandboxPolicy("danger-full-access")["type"]; got != "dangerFullAccess" {
		tester.Fatalf("expected dangerFullAccess, got %#v", got)
	}
	if got := mapApprovalPolicy("on-failure"); got != "" {
		tester.Fatalf("expected deprecated on-failure to be omitted, got %q", got)
	}
	if got := mapApprovalPolicy("on-request"); got != "on-request" {
		tester.Fatalf("expected on-request, got %q", got)
	}
}


func TestBoundThreadReadPreservesRecentProseBeforeDroppingOldTurns(tester *testing.T) {
	longProse := strings.Repeat("详细分析历史对话渲染架构与性能指标。", 180)
	hugeOutput := strings.Repeat("verbose log line\n", 1500)
	turns := make([]ThreadTurnDTO, 0, 20)
	for idx := 0; idx < 20; idx++ {
		turns = append(turns, ThreadTurnDTO{
			ID:     "turn-" + string(rune('a'+idx)),
			Index:  idx,
			Status: "completed",
			Items: []ThreadItemDTO{
				{ID: "u", Type: "user_message", Text: "User prompt"},
				{ID: "c", Type: "command", Command: "go test ./...", Output: hugeOutput},
				{ID: "a", Type: "agent_message", Text: longProse},
			},
		})
	}

	bounded := BoundThreadReadDTO(ThreadReadDTO{
		HomeID:     "default",
		Thread:     ThreadSummaryDTO{ID: "thr-big"},
		Turns:      turns,
		TotalTurns: 20,
		HasMore:    false,
	})
	raw, _ := json.Marshal(bounded)
	if len(raw) > MaxPayloadBytes {
		tester.Fatalf("expected payload <= %d, got %d", MaxPayloadBytes, len(raw))
	}
	if len(bounded.Turns) == 0 {
		tester.Fatalf("expected at least one turn kept")
	}
	latest := bounded.Turns[len(bounded.Turns)-1]
	if latest.Index != 19 {
		tester.Fatalf("expected newest turn 19 preserved, got %d", latest.Index)
	}
	var latestAgentText string
	for _, item := range latest.Items {
		if item.Type == "agent_message" {
			latestAgentText = item.Text
		}
	}
	if latestAgentText != longProse {
		tester.Fatalf("expected latest assistant prose intact (len %d), got len %d", len(longProse), len(latestAgentText))
	}
}
