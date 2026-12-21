package discovery

import (
	"os"
	"path/filepath"
	"sort"
	"strings"

	toml "github.com/pelletier/go-toml/v2"
)

type ModelProviderConfig struct {
	Name    string `toml:"name"`
	BaseURL string `toml:"base_url"`
	WireAPI string `toml:"wire_api"`
}

type ProfileConfig struct {
	Model                string `toml:"model"`
	ModelProvider        string `toml:"model_provider"`
	ModelReasoningEffort string `toml:"model_reasoning_effort"`
}

type CodexConfig struct {
	Model                   string                         `toml:"model"`
	ModelProvider           string                         `toml:"model_provider"`
	ModelReasoningEffort    string                         `toml:"model_reasoning_effort"`
	OpenAIBaseURL           string                         `toml:"openai_base_url"`
	ModelCatalogJSON        string                         `toml:"model_catalog_json"`
	CLIAuthCredentialsStore string                         `toml:"cli_auth_credentials_store"`
	Profiles                map[string]ProfileConfig       `toml:"profiles"`
	ModelProviders          map[string]ModelProviderConfig `toml:"model_providers"`
}

func ParseCodexConfig(homeDir string) CodexConfig {
	var parsed CodexConfig
	if strings.TrimSpace(homeDir) == "" {
		return parsed
	}
	raw, err := os.ReadFile(filepath.Join(homeDir, "config.toml"))
	if err != nil {
		return parsed
	}
	_ = toml.Unmarshal(raw, &parsed)
	return parsed
}

func (cfg CodexConfig) ProfileNames() []string {
	names := make([]string, 0, len(cfg.Profiles))
	for name := range cfg.Profiles {
		if trimmed := strings.TrimSpace(name); trimmed != "" {
			names = append(names, trimmed)
		}
	}
	sort.Strings(names)
	return names
}

func (cfg CodexConfig) KnownProvider(providerID string) bool {
	normalized := strings.TrimSpace(providerID)
	if normalized == "" {
		return false
	}
	switch normalized {
	case "openai", "amazon-bedrock", "amazon-bedrock-runtime", "gcp", "ollama", "lmstudio":
		return true
	}
	_, exists := cfg.ModelProviders[normalized]
	return exists
}

func (cfg CodexConfig) MagpieGatewayURL() string {
	if isMagpieURL(cfg.OpenAIBaseURL) {
		return strings.TrimRight(strings.TrimSpace(cfg.OpenAIBaseURL), "/")
	}
	if cfg.ModelProvider != "" {
		if provider, exists := cfg.ModelProviders[cfg.ModelProvider]; exists && isMagpieURL(provider.BaseURL) {
			return strings.TrimRight(strings.TrimSpace(provider.BaseURL), "/")
		}
	}
	for _, provider := range cfg.ModelProviders {
		if isMagpieURL(provider.BaseURL) {
			return strings.TrimRight(strings.TrimSpace(provider.BaseURL), "/")
		}
	}
	return ""
}

func (cfg CodexConfig) HasMagpieSignal(homeDir string, env EnvSnapshot) bool {
	if cfg.MagpieGatewayURL() != "" {
		return true
	}
	if strings.Contains(strings.ToLower(cfg.ModelCatalogJSON), "magpie") {
		return true
	}
	if homeDir != "" {
		if _, err := os.Stat(filepath.Join(homeDir, "magpie-models.json")); err == nil {
			return true
		}
	}
	for _, magpieDir := range MagpieConfigDirs(env) {
		if _, err := os.Stat(filepath.Join(magpieDir, "quotas.json")); err == nil {
			return true
		}
		if _, err := os.Stat(filepath.Join(magpieDir, "config.json")); err == nil {
			return true
		}
	}
	return false
}

func MagpieConfigDirs(env EnvSnapshot) []string {
	candidates := []string{}
	if env.HomeDir != "" {
		candidates = append(candidates, filepath.Join(env.HomeDir, ".config", "magpie"))
	}
	if env.AppData != "" {
		candidates = append(candidates, filepath.Join(env.AppData, "magpie"))
	}
	if env.LocalAppData != "" {
		candidates = append(candidates, filepath.Join(env.LocalAppData, "magpie"))
	}
	return candidates
}

func isMagpieURL(rawURL string) bool {
	lower := strings.ToLower(strings.TrimSpace(rawURL))
	if lower == "" {
		return false
	}
	return strings.Contains(lower, "127.0.0.1:3425") ||
		strings.Contains(lower, "localhost:3425") ||
		strings.Contains(lower, "magpie")
}
