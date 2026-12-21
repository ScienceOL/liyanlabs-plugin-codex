package appserver

import (
	"bufio"
	"context"
	"encoding/json"
	"os"
	"testing"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
)

func TestHelperFakeAppServer(tester *testing.T) {
	if os.Getenv("CODEX_FAKE_APP_SERVER") != "1" {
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
		switch method {
		case "initialize":
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{"userAgent": "fake-codex"}})
		case "thread/start":
			_ = encoder.Encode(map[string]any{
				"id":     reqID,
				"result": map[string]any{"thread": map[string]any{"id": "thr-1"}},
			})
		case "turn/start":
			_ = encoder.Encode(map[string]any{
				"id":     reqID,
				"result": map[string]any{"turn": map[string]any{"id": "turn-1", "status": "inProgress"}},
			})
			_ = encoder.Encode(map[string]any{
				"method": "turn/started",
				"params": map[string]any{"threadId": "thr-1", "turn": map[string]any{"id": "turn-1"}},
			})
			_ = encoder.Encode(map[string]any{
				"method": "item/agentMessage/delta",
				"params": map[string]any{"threadId": "thr-1", "itemId": "msg-1", "delta": "Hello "},
			})
			_ = encoder.Encode(map[string]any{
				"id":     9001,
				"method": "item/commandExecution/requestApproval",
				"params": map[string]any{"threadId": "thr-1", "turnId": "turn-1", "command": "git status", "cwd": "/repo"},
			})
		case "turn/steer":
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{"turnId": "turn-1"}})
		case "turn/interrupt":
			_ = encoder.Encode(map[string]any{"id": reqID, "result": map[string]any{}})
		case "":
			if idFloat, ok := reqID.(float64); ok && int64(idFloat) == 9001 {
				resMap, _ := msg["result"].(map[string]any)
				decision, _ := resMap["decision"].(string)
				_ = encoder.Encode(map[string]any{
					"method": "item/agentMessage/delta",
					"params": map[string]any{"threadId": "thr-1", "itemId": "msg-1", "delta": "approved:" + decision},
				})
				_ = encoder.Encode(map[string]any{
					"method": "turn/completed",
					"params": map[string]any{"threadId": "thr-1", "turn": map[string]any{"id": "turn-1", "status": "completed"}},
				})
			}
		}
	}
	os.Exit(0)
}

func TestClientHandshakeStreamingAndApprovalRoundTrip(tester *testing.T) {
	tester.Setenv("CODEX_FAKE_APP_SERVER", "1")
	exePath, err := os.Executable()
	if err != nil {
		tester.Fatalf("os.Executable: %v", err)
	}
	home := discovery.Home{HomeID: "default", Dir: tester.TempDir()}
	client, err := SpawnClient(
		context.Background(),
		exePath,
		home,
		discovery.EnvSnapshot{},
		"-test.run=TestHelperFakeAppServer",
	)
	if err != nil {
		tester.Fatalf("spawn fake app-server: %v", err)
	}
	defer client.Close()

	if _, err := client.Call(context.Background(), "thread/start", map[string]any{"cwd": "/repo"}); err != nil {
		tester.Fatalf("thread/start: %v", err)
	}
	client.Events().MarkTurnStarted("thr-1", "turn-1")
	if _, err := client.Call(context.Background(), "turn/start", map[string]any{"threadId": "thr-1"}); err != nil {
		tester.Fatalf("turn/start: %v", err)
	}

	var approvalID string
	deadline := time.Now().Add(4 * time.Second)
	for time.Now().Before(deadline) {
		snap := client.Events().Poll("thr-1", 0)
		if len(snap.PendingApprovals) == 1 {
			approvalID = snap.PendingApprovals[0].ApprovalID
			break
		}
		time.Sleep(25 * time.Millisecond)
	}
	if approvalID == "" {
		tester.Fatalf("never received pending approval from fake app-server")
	}
	if err := client.ResolveApproval("thr-1", approvalID, "accept_for_session", nil); err != nil {
		tester.Fatalf("resolve approval: %v", err)
	}

	deadline = time.Now().Add(4 * time.Second)
	for time.Now().Before(deadline) {
		snap := client.Events().Poll("thr-1", 0)
		if snap.State == "completed" {
			if snap.LastAnswer != "Hello approved:acceptForSession" {
				tester.Fatalf("unexpected final answer: %q", snap.LastAnswer)
			}
			return
		}
		time.Sleep(25 * time.Millisecond)
	}
	tester.Fatalf("turn did not complete after approval response")
}

func TestResolveResumeModelProvider(tester *testing.T) {
	cfg := discovery.CodexConfig{
		ModelProviders: map[string]discovery.ModelProviderConfig{
			"magpie": {Name: "Magpie"},
		},
	}
	if got := ResolveResumeModelProvider("magpie", cfg); got != "magpie" {
		tester.Fatalf("expected magpie, got %q", got)
	}
	if got := ResolveResumeModelProvider("openai", cfg); got != "openai" {
		tester.Fatalf("expected openai, got %q", got)
	}
	if got := ResolveResumeModelProvider("custom-deleted", cfg); got != "" {
		tester.Fatalf("expected empty for unknown provider, got %q", got)
	}
}

func TestEventHubCursorAndFastCompletionRace(tester *testing.T) {
	hub := NewEventHub()
	cursorBeforeTurn1 := hub.CurrentCursor("thr-race")
	if cursorBeforeTurn1 != 0 {
		tester.Fatalf("expected initial cursor 0, got %d", cursorBeforeTurn1)
	}
	hub.HandleNotification("turn/started", json.RawMessage(`{"threadId":"thr-race","turn":{"id":"turn-1"}}`))
	hub.HandleNotification("item/agentMessage/delta", json.RawMessage(`{"threadId":"thr-race","itemId":"m1","delta":"fast-1"}`))
	hub.HandleNotification("turn/completed", json.RawMessage(`{"threadId":"thr-race","turn":{"id":"turn-1","status":"completed"}}`))

	hub.MarkTurnStarted("thr-race", "turn-1")
	snap1 := hub.Poll("thr-race", cursorBeforeTurn1)
	if snap1.State != "completed" {
		tester.Fatalf("MarkTurnStarted clobbered fast completed state: %s", snap1.State)
	}
	if snap1.LastAnswer != "fast-1" || len(snap1.Events) != 2 {
		tester.Fatalf("unexpected turn1 poll: %+v", snap1)
	}

	cursorBeforeTurn2 := hub.CurrentCursor("thr-race")
	hub.HandleNotification("turn/started", json.RawMessage(`{"threadId":"thr-race","turn":{"id":"turn-2"}}`))
	hub.HandleNotification("item/agentMessage/delta", json.RawMessage(`{"threadId":"thr-race","itemId":"m2","delta":"fast-2"}`))
	hub.HandleNotification("turn/completed", json.RawMessage(`{"threadId":"thr-race","turn":{"id":"turn-2","status":"completed"}}`))
	hub.MarkTurnStarted("thr-race", "turn-2")

	snap2 := hub.Poll("thr-race", cursorBeforeTurn2)
	if snap2.State != "completed" || snap2.LastAnswer != "fast-2" {
		tester.Fatalf("unexpected turn2 state/answer: %+v", snap2)
	}
	for _, ev := range snap2.Events {
		if ev.Text == "fast-1" {
			tester.Fatalf("turn2 poll replayed turn1 delta: %+v", snap2.Events)
		}
	}
}
