package discovery

import (
	"net"
	"net/http"
	"net/url"
	"os"
	"os/user"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

type EnvSnapshot struct {
	HomeDir      string
	CodexHomeEnv string
	Path         string
	HTTPProxy    string
	HTTPSProxy   string
	AllProxy     string
	NoProxy      string
	AppData      string
	LocalAppData string
	TempDir      string
	Extra        map[string]string
}

func ResolveEnvironment() EnvSnapshot {
	snapshot := EnvSnapshot{
		Extra: map[string]string{},
	}
	snapshot.HomeDir = resolveUserHome()
	hydratePlatformEnvironment(&snapshot)
	if envCodexHome := strings.TrimSpace(os.Getenv("CODEX_HOME")); envCodexHome != "" {
		snapshot.CodexHomeEnv = envCodexHome
	}
	if envPath := strings.TrimSpace(os.Getenv("PATH")); envPath != "" {
		snapshot.Path = mergePathLists(envPath, snapshot.Path)
	}
	if envHTTP := firstNonEmpty(os.Getenv("HTTP_PROXY"), os.Getenv("http_proxy")); envHTTP != "" {
		snapshot.HTTPProxy = envHTTP
	}
	if envHTTPS := firstNonEmpty(os.Getenv("HTTPS_PROXY"), os.Getenv("https_proxy")); envHTTPS != "" {
		snapshot.HTTPSProxy = envHTTPS
	}
	if envAll := firstNonEmpty(os.Getenv("ALL_PROXY"), os.Getenv("all_proxy")); envAll != "" {
		snapshot.AllProxy = envAll
	}
	if envNoProxy := firstNonEmpty(os.Getenv("NO_PROXY"), os.Getenv("no_proxy")); envNoProxy != "" {
		snapshot.NoProxy = envNoProxy
	}
	if snapshot.TempDir == "" {
		snapshot.TempDir = os.TempDir()
	}
	return snapshot
}

func (snapshot EnvSnapshot) ChildEnv(codexHome string) []string {
	envMap := map[string]string{}
	for _, rawEntry := range os.Environ() {
		sepIdx := strings.IndexByte(rawEntry, '=')
		if sepIdx <= 0 {
			continue
		}
		key := rawEntry[:sepIdx]
		val := rawEntry[sepIdx+1:]
		if key == "LIYANLABS_PROVIDER_BOOTSTRAP_FD" {
			continue
		}
		envMap[normalizeEnvKey(key)] = key + "=" + val
	}
	setIfPresent := func(key string, val string) {
		if strings.TrimSpace(val) == "" {
			return
		}
		envMap[normalizeEnvKey(key)] = key + "=" + val
	}
	for key, val := range snapshot.Extra {
		setIfPresent(key, val)
	}
	if runtime.GOOS == "windows" {
		setIfPresent("USERPROFILE", snapshot.HomeDir)
		setIfPresent("APPDATA", snapshot.AppData)
		setIfPresent("LOCALAPPDATA", snapshot.LocalAppData)
		setIfPresent("TEMP", snapshot.TempDir)
		setIfPresent("TMP", snapshot.TempDir)
	} else {
		setIfPresent("HOME", snapshot.HomeDir)
		setIfPresent("TMPDIR", snapshot.TempDir)
	}
	setIfPresent("PATH", snapshot.Path)
	setIfPresent("HTTP_PROXY", snapshot.HTTPProxy)
	setIfPresent("HTTPS_PROXY", snapshot.HTTPSProxy)
	setIfPresent("ALL_PROXY", snapshot.AllProxy)
	setIfPresent("NO_PROXY", snapshot.NoProxy)
	if strings.TrimSpace(codexHome) != "" {
		setIfPresent("CODEX_HOME", codexHome)
	}
	result := make([]string, 0, len(envMap))
	for _, pair := range envMap {
		result = append(result, pair)
	}
	return result
}

func (snapshot EnvSnapshot) ExpandHome(rawPath string) string {
	trimmed := strings.TrimSpace(rawPath)
	if trimmed == "" {
		return ""
	}
	if trimmed == "~" && snapshot.HomeDir != "" {
		return snapshot.HomeDir
	}
	if (strings.HasPrefix(trimmed, "~/") || strings.HasPrefix(trimmed, `~\`)) && snapshot.HomeDir != "" {
		return filepath.Join(snapshot.HomeDir, trimmed[2:])
	}
	return trimmed
}

func (snapshot EnvSnapshot) HTTPClient(timeout time.Duration) *http.Client {
	baseTransport, ok := http.DefaultTransport.(*http.Transport)
	var transport *http.Transport
	if ok && baseTransport != nil {
		transport = baseTransport.Clone()
	} else {
		transport = &http.Transport{}
	}
	transport.Proxy = snapshot.ProxyURL
	return &http.Client{
		Timeout:   timeout,
		Transport: transport,
	}
}

func (snapshot EnvSnapshot) ProxyURL(req *http.Request) (*url.URL, error) {
	if req == nil || req.URL == nil {
		return nil, nil
	}
	host := strings.ToLower(strings.TrimSpace(req.URL.Hostname()))
	if isLoopbackHost(host) || matchesNoProxy(host, req.URL.Port(), snapshot.NoProxy) {
		return nil, nil
	}
	var rawProxy string
	switch strings.ToLower(req.URL.Scheme) {
	case "https":
		rawProxy = firstNonEmpty(snapshot.HTTPSProxy, snapshot.AllProxy)
	case "http":
		rawProxy = firstNonEmpty(snapshot.HTTPProxy, snapshot.AllProxy)
	default:
		rawProxy = snapshot.AllProxy
	}
	if rawProxy == "" {
		return http.ProxyFromEnvironment(req)
	}
	return parseProxyURL(rawProxy)
}

func parseProxyURL(rawProxy string) (*url.URL, error) {
	trimmed := strings.TrimSpace(rawProxy)
	if trimmed == "" {
		return nil, nil
	}
	if !strings.Contains(trimmed, "://") {
		trimmed = "http://" + trimmed
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Host == "" {
		return nil, err
	}
	return parsed, nil
}

func isLoopbackHost(host string) bool {
	if host == "" || host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func matchesNoProxy(host string, port string, noProxy string) bool {
	if strings.TrimSpace(noProxy) == "" || host == "" {
		return false
	}
	hostPort := host
	if port != "" {
		hostPort = net.JoinHostPort(host, port)
	}
	entries := strings.FieldsFunc(noProxy, func(ch rune) bool {
		return ch == ',' || ch == ';'
	})
	for _, rawEntry := range entries {
		entry := strings.ToLower(strings.TrimSpace(rawEntry))
		if entry == "" {
			continue
		}
		if entry == "*" {
			return true
		}
		if entry == "<local>" {
			if !strings.Contains(host, ".") {
				return true
			}
			continue
		}
		entry = strings.TrimPrefix(entry, "*.")
		entry = strings.TrimPrefix(entry, ".")
		if entry == "" {
			continue
		}
		if host == entry || hostPort == entry || strings.HasSuffix(host, "."+entry) {
			return true
		}
	}
	return false
}

func resolveUserHome() string {
	if currentUser, err := user.Current(); err == nil && strings.TrimSpace(currentUser.HomeDir) != "" {
		return filepath.Clean(currentUser.HomeDir)
	}
	if homeDir, err := os.UserHomeDir(); err == nil && strings.TrimSpace(homeDir) != "" {
		return filepath.Clean(homeDir)
	}
	return ""
}

func normalizeEnvKey(key string) string {
	if runtime.GOOS == "windows" {
		return strings.ToUpper(key)
	}
	return key
}

func mergePathLists(lists ...string) string {
	seen := map[string]struct{}{}
	merged := make([]string, 0, 16)
	for _, list := range lists {
		for _, rawSegment := range filepath.SplitList(list) {
			segment := strings.TrimSpace(rawSegment)
			if segment == "" {
				continue
			}
			dedupKey := segment
			if runtime.GOOS == "windows" {
				dedupKey = strings.ToLower(segment)
			}
			if _, exists := seen[dedupKey]; exists {
				continue
			}
			seen[dedupKey] = struct{}{}
			merged = append(merged, segment)
		}
	}
	return strings.Join(merged, string(os.PathListSeparator))
}

func firstNonEmpty(values ...string) string {
	for _, val := range values {
		if trimmed := strings.TrimSpace(val); trimmed != "" {
			return trimmed
		}
	}
	return ""
}
