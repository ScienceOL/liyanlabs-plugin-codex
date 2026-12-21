package provider

import (
	"bytes"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/service"
)

func TestDecodeBootstrapValidatesSchemaAndOptionalFields(tester *testing.T) {
	localDataDir := tester.TempDir()
	validPayload := map[string]any{
		"protocol": "plugin-provider-bootstrap/2",
		"provider": "codex",
		"binding": map[string]any{
			"owner":          "owner-1",
			"deviceId":       "device-1",
			"generation":     2,
			"installationId": "inst-1",
			"capabilityKey":  "codex",
			"releaseDigest":  strings.Repeat("a", 64),
		},
		"configurationSchemaDigest": ConfigurationDigest(),
		"configurationVersion":      1,
		"configuration": map[string]string{
			"codex_home":   "~/.codex",
			"codex_binary": "codex",
		},
		"localDataDirectory": localDataDir,
	}
	raw, _ := json.Marshal(validPayload)
	cfg, err := DecodeBootstrap(raw)
	if err != nil {
		tester.Fatalf("expected valid bootstrap, got err: %v", err)
	}
	if cfg.Configuration["codex_home"] != "~/.codex" {
		tester.Fatalf("unexpected configuration: %+v", cfg.Configuration)
	}

	validPayload["configuration"] = map[string]string{"unknown_key": "bad"}
	badRaw, _ := json.Marshal(validPayload)
	if _, err := DecodeBootstrap(badRaw); err == nil {
		tester.Fatalf("expected undeclared config key rejection")
	}
}

func TestServerMCPProtocolAndStructuredContent(tester *testing.T) {
	fakeUser := tester.TempDir()
	homeDir := filepath.Join(fakeUser, ".codex")
	if err := os.MkdirAll(homeDir, 0o755); err != nil {
		tester.Fatalf("mkdir home: %v", err)
	}
	if err := os.WriteFile(filepath.Join(homeDir, "config.toml"), []byte("model = \"gpt-5.4\"\n"), 0o600); err != nil {
		tester.Fatalf("write config: %v", err)
	}
	env := discovery.EnvSnapshot{HomeDir: fakeUser, CodexHomeEnv: homeDir}
	svc := service.New(service.Options{Env: &env, IncludeWSL: false})
	defer svc.Close()
	srv := NewServer(svc)

	requests := []string{
		`{"jsonrpc":"2.0","id":"liyanlabs.initialize","method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"liyanlabs-runner","version":"1.0.0"}}}`,
		`{"jsonrpc":"2.0","method":"notifications/initialized","params":{}}`,
		`{"jsonrpc":"2.0","id":"req-list","method":"tools/list","params":{}}`,
		`{"jsonrpc":"2.0","id":"req-overview","method":"tools/call","params":{"name":"codex.overview","arguments":{}}}`,
		`{"jsonrpc":"2.0","id":"req-missing","method":"tools/call","params":{"name":"codex.thread.read","arguments":{"threadId":"does-not-exist"}}}`,
	}
	input := bytes.NewBufferString(strings.Join(requests, "\n") + "\n")
	var output bytes.Buffer

	if err := srv.Serve(context.Background(), input, &output); err != nil {
		tester.Fatalf("serve failed: %v", err)
	}
	lines := strings.Split(strings.TrimSpace(output.String()), "\n")
	if len(lines) != 4 {
		tester.Fatalf("expected 4 JSON-RPC responses, got %d: %s", len(lines), output.String())
	}

	var listResp struct {
		Result struct {
			Tools []map[string]any `json:"tools"`
		} `json:"result"`
	}
	if err := json.Unmarshal([]byte(lines[1]), &listResp); err != nil || len(listResp.Result.Tools) != 18 {
		tester.Fatalf("expected 18 tools in tools/list, got %d err=%v", len(listResp.Result.Tools), err)
	}

	var overviewResp struct {
		Result struct {
			Content           []any          `json:"content"`
			StructuredContent map[string]any `json:"structuredContent"`
			IsError           bool           `json:"isError"`
		} `json:"result"`
	}
	if err := json.Unmarshal([]byte(lines[2]), &overviewResp); err != nil || overviewResp.Result.IsError || len(overviewResp.Result.Content) != 0 || overviewResp.Result.StructuredContent == nil {
		tester.Fatalf("unexpected overview response: %s", lines[2])
	}

	var errResp struct {
		Result struct {
			Content []map[string]string `json:"content"`
			IsError bool                `json:"isError"`
		} `json:"result"`
	}
	if err := json.Unmarshal([]byte(lines[3]), &errResp); err != nil || !errResp.Result.IsError || len(errResp.Result.Content) != 1 || errResp.Result.Content[0]["type"] != "text" {
		tester.Fatalf("unexpected error response: %s", lines[3])
	}
}
