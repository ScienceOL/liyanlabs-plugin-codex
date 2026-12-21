package service

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func TestLocalHostCodexSmoke(tester *testing.T) {
	if testing.Short() {
		tester.Skip("skipping host smoke test in short mode")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	svc := New(Options{IncludeWSL: false})
	defer svc.Close()

	overviewAny, err := svc.Dispatch(ctx, "codex.overview", json.RawMessage(`{}`), CallContext{})
	if err != nil {
		tester.Fatalf("codex.overview failed: %v", err)
	}
	overview := overviewAny.(OverviewDTO)
	overviewRaw, _ := json.Marshal(overview)
	if len(overviewRaw) > MaxPayloadBytes {
		tester.Fatalf("overview exceeded 220KiB: %d", len(overviewRaw))
	}
	if strings.Contains(strings.ToLower(string(overviewRaw)), ".exe") {
		tester.Fatalf("overview must not expose raw binary paths: %s", string(overviewRaw))
	}
	if len(overview.Homes) == 0 {
		tester.Skip("no local ~/.codex home present on host")
	}
	tester.Logf("host codex runtime: available=%v version=%q appServer=%v homes=%d defaultHome=%q",
		overview.Runtime.Available, overview.Runtime.Version, overview.Runtime.AppServerSupported, len(overview.Homes), overview.DefaultHomeID)

	modelsAny, err := svc.Dispatch(ctx, "codex.models.list", json.RawMessage(`{}`), CallContext{})
	if err != nil {
		tester.Fatalf("codex.models.list failed: %v", err)
	}
	models := modelsAny.(ModelsListDTO)
	if len(models.Models) == 0 {
		tester.Fatalf("expected non-empty models list")
	}

	threadsAny, err := svc.Dispatch(ctx, "codex.threads.list", json.RawMessage(`{"limit":5}`), CallContext{})
	if err != nil {
		tester.Fatalf("codex.threads.list failed: %v", err)
	}
	threads := threadsAny.(ThreadsListDTO)
	threadsRaw, _ := json.Marshal(threads)
	if len(threadsRaw) > MaxPayloadBytes {
		tester.Fatalf("threads.list exceeded 220KiB: %d", len(threadsRaw))
	}
	tester.Logf("host codex threads returned=%d workspaces=%d", len(threads.Threads), len(threads.Workspaces))

	if len(threads.Threads) > 0 {
		readArgs, _ := json.Marshal(map[string]any{"threadId": threads.Threads[0].ID, "limit": 5})
		readAny, readErr := svc.Dispatch(ctx, "codex.thread.read", readArgs, CallContext{})
		if readErr != nil {
			tester.Fatalf("codex.thread.read failed: %v", readErr)
		}
		readRaw, _ := json.Marshal(readAny)
		if len(readRaw) > MaxPayloadBytes {
			tester.Fatalf("thread.read exceeded 220KiB: %d", len(readRaw))
		}
	}

	accountAny, err := svc.Dispatch(ctx, "codex.account.status", json.RawMessage(`{}`), CallContext{})
	if err != nil {
		tester.Fatalf("codex.account.status failed: %v", err)
	}
	accountRaw, _ := json.Marshal(accountAny)
	if len(accountRaw) > MaxPayloadBytes {
		tester.Fatalf("account.status exceeded 220KiB: %d", len(accountRaw))
	}
}
