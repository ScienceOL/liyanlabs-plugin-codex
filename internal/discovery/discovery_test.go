package discovery

import (
	"context"
	"net/http"
	"os"
	"path/filepath"
	"testing"
)

func TestParseCodexConfigAndMagpieDetection(tester *testing.T) {
	tempDir := tester.TempDir()
	configText := `
model = "gpt-5.4"
model_provider = "magpie"
model_reasoning_effort = "high"
openai_base_url = "http://127.0.0.1:3425/v1"
cli_auth_credentials_store = "file"

[profiles.fast]
model = "gpt-5.3-codex-spark"
model_reasoning_effort = "low"

[model_providers.magpie]
name = "Magpie"
base_url = "http://127.0.0.1:3425/v1"
`
	if err := os.WriteFile(filepath.Join(tempDir, "config.toml"), []byte(configText), 0o600); err != nil {
		tester.Fatalf("write config.toml: %v", err)
	}
	parsed := ParseCodexConfig(tempDir)
	if parsed.Model != "gpt-5.4" || parsed.ModelProvider != "magpie" || parsed.ModelReasoningEffort != "high" {
		tester.Fatalf("unexpected parsed config: %+v", parsed)
	}
	if len(parsed.ProfileNames()) != 1 || parsed.ProfileNames()[0] != "fast" {
		tester.Fatalf("unexpected profiles: %+v", parsed.ProfileNames())
	}
	if !parsed.KnownProvider("magpie") || !parsed.KnownProvider("openai") || parsed.KnownProvider("unknown") {
		tester.Fatalf("unexpected KnownProvider results")
	}
	if parsed.MagpieGatewayURL() != "http://127.0.0.1:3425/v1" {
		tester.Fatalf("unexpected magpie URL: %q", parsed.MagpieGatewayURL())
	}
	if !parsed.HasMagpieSignal(tempDir, EnvSnapshot{HomeDir: tempDir}) {
		tester.Fatalf("expected magpie detection")
	}
}

func TestDiscoverHomesMultiProfileAndDedup(tester *testing.T) {
	fakeUser := tester.TempDir()
	defaultDir := filepath.Join(fakeUser, ".codex")
	workDir := filepath.Join(fakeUser, ".codex-work")
	nestedDir := filepath.Join(defaultDir, "team-profile")
	for _, dir := range []string{defaultDir, workDir, nestedDir} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			tester.Fatalf("mkdir %s: %v", dir, err)
		}
		if err := os.WriteFile(filepath.Join(dir, "config.toml"), []byte("model = \"gpt-5.4\"\n"), 0o600); err != nil {
			tester.Fatalf("write config: %v", err)
		}
	}
	homes, defaultHomeID := DiscoverHomes(context.Background(), HomeOptions{
		Env: EnvSnapshot{
			HomeDir:      fakeUser,
			CodexHomeEnv: defaultDir,
		},
		IncludeWSL: false,
	})
	if defaultHomeID != "default" {
		tester.Fatalf("expected defaultHomeID=default, got %q", defaultHomeID)
	}
	if len(homes) != 3 {
		tester.Fatalf("expected 3 deduplicated homes, got %d: %+v", len(homes), homes)
	}
	if homes[0].HomeID != "default" || homes[1].HomeID != "profile:work" || homes[2].HomeID != "profile:team-profile" {
		tester.Fatalf("unexpected home IDs: %+v", homes)
	}
}

func TestParseCodexVersion(tester *testing.T) {
	if got := parseCodexVersion("codex-cli 0.174.0\n"); got != "0.174.0" {
		tester.Fatalf("unexpected version: %q", got)
	}
}

func TestEnvSnapshotProxyURLAndNoProxy(tester *testing.T) {
	snapshot := EnvSnapshot{
		HTTPProxy:  "http://127.0.0.1:7897",
		HTTPSProxy: "127.0.0.1:7897",
		NoProxy:    "internal.local;*.corp.example,<local>",
	}
	externalReq, _ := http.NewRequest(http.MethodGet, "https://chatgpt.com/backend-api/wham/usage", nil)
	proxyURL, err := snapshot.ProxyURL(externalReq)
	if err != nil || proxyURL == nil || proxyURL.String() != "http://127.0.0.1:7897" {
		tester.Fatalf("expected external https proxy, got url=%v err=%v", proxyURL, err)
	}
	loopbackReq, _ := http.NewRequest(http.MethodGet, "http://127.0.0.1:3425/v1/models", nil)
	loopbackProxy, err := snapshot.ProxyURL(loopbackReq)
	if err != nil || loopbackProxy != nil {
		tester.Fatalf("expected loopback bypass, got url=%v err=%v", loopbackProxy, err)
	}
	bypassReq, _ := http.NewRequest(http.MethodGet, "https://api.corp.example/v1", nil)
	bypassProxy, err := snapshot.ProxyURL(bypassReq)
	if err != nil || bypassProxy != nil {
		tester.Fatalf("expected no_proxy bypass, got url=%v err=%v", bypassProxy, err)
	}
	localShortReq, _ := http.NewRequest(http.MethodGet, "http://intranet/health", nil)
	localShortProxy, err := snapshot.ProxyURL(localShortReq)
	if err != nil || localShortProxy != nil {
		tester.Fatalf("expected <local> bypass, got url=%v err=%v", localShortProxy, err)
	}
}
