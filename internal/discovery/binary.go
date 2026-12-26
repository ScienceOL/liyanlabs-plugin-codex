package discovery

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/process"
)

type RuntimeProbe struct {
	Available          bool
	Version            string
	AppServerSupported bool
	Error              string
	BinaryPath         string
}

func ProbeBinary(ctx context.Context, configuredBinary string, env EnvSnapshot) RuntimeProbe {
	binaryPath, resolveErr := ResolveCodexBinary(configuredBinary, env)
	if resolveErr != nil {
		return RuntimeProbe{
			Available:          false,
			AppServerSupported: false,
			Error:              "Codex CLI not found on this device. Install Codex CLI (or Codex Desktop) and ensure codex is available on PATH.",
		}
	}
	probeCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()

	versionCmd := exec.CommandContext(probeCtx, binaryPath, "--version")
	versionCmd.Env = env.ChildEnv("")
	process.PrepareCommand(versionCmd)
	rawVersion, err := versionCmd.CombinedOutput()
	if err != nil {
		return RuntimeProbe{
			Available:          false,
			AppServerSupported: false,
			Error:              "Codex CLI failed version check.",
		}
	}
	versionStr := parseCodexVersion(string(rawVersion))

	helpCtx, helpCancel := context.WithTimeout(ctx, 3*time.Second)
	defer helpCancel()
	helpCmd := exec.CommandContext(helpCtx, binaryPath, "app-server", "--help")
	helpCmd.Env = env.ChildEnv("")
	process.PrepareCommand(helpCmd)
	helpOut, helpErr := helpCmd.CombinedOutput()
	appServerSupported := helpErr == nil && strings.Contains(strings.ToLower(string(helpOut)), "app-server")

	return RuntimeProbe{
		Available:          true,
		Version:            versionStr,
		AppServerSupported: appServerSupported,
		BinaryPath:         binaryPath,
	}
}

func ResolveCodexBinary(configuredBinary string, env EnvSnapshot) (string, error) {
	configured := env.ExpandHome(configuredBinary)
	if configured != "" {
		if filepath.IsAbs(configured) || strings.ContainsAny(configured, `/\`) {
			if isExecutableFile(configured) {
				return configured, nil
			}
			return "", errors.New("configured codex binary does not exist")
		}
		if found := lookupInPath(configured, env.Path); found != "" {
			return found, nil
		}
		return "", errors.New("configured codex binary not found in PATH")
	}

	names := []string{"codex"}
	if runtime.GOOS == "windows" {
		names = []string{"codex.exe", "codex.cmd", "codex.bat", "codex"}
	}
	for _, name := range names {
		if found := lookupInPath(name, env.Path); found != "" {
			return found, nil
		}
	}
	for _, bundled := range desktopBundledCandidates(env) {
		if isExecutableFile(bundled) {
			return bundled, nil
		}
	}
	return "", errors.New("codex binary not found")
}

func lookupInPath(name string, pathList string) string {
	for _, dir := range filepath.SplitList(pathList) {
		trimmedDir := strings.TrimSpace(dir)
		if trimmedDir == "" {
			continue
		}
		candidate := filepath.Join(trimmedDir, name)
		if isExecutableFile(candidate) {
			return candidate
		}
	}
	return ""
}

func desktopBundledCandidates(env EnvSnapshot) []string {
	switch runtime.GOOS {
	case "darwin":
		return []string{
			"/Applications/Codex.app/Contents/Resources/codex",
			filepath.Join(env.HomeDir, "Applications", "Codex.app", "Contents", "Resources", "codex"),
		}
	case "windows":
		candidates := []string{}
		programFiles := firstNonEmpty(env.Extra["PROGRAMFILES"], os.Getenv("ProgramFiles"), `C:\Program Files`)
		if programFiles != "" {
			if matches, err := filepath.Glob(filepath.Join(programFiles, "WindowsApps", "OpenAI.Codex_*", "app", "resources", "codex.exe")); err == nil {
				sort.Sort(sort.Reverse(sort.StringSlice(matches)))
				candidates = append(candidates, matches...)
			}
		}
		if env.LocalAppData != "" {
			candidates = append(candidates,
				filepath.Join(env.LocalAppData, "Programs", "Codex", "resources", "codex.exe"),
				filepath.Join(env.LocalAppData, "Programs", "Codex", "resources", "app.asar.unpacked", "codex.exe"),
			)
			if matches, err := filepath.Glob(filepath.Join(env.LocalAppData, "Packages", "OpenAI.Codex_*", "LocalCache", "Local", "codex.exe")); err == nil {
				sort.Sort(sort.Reverse(sort.StringSlice(matches)))
				candidates = append(candidates, matches...)
			}
		}
		if env.AppData != "" {
			candidates = append(candidates, filepath.Join(env.AppData, "npm", "codex.cmd"))
		}
		return candidates
	default:
		return []string{
			"/opt/Codex/resources/codex",
			"/usr/lib/codex/codex",
		}
	}
}

func isExecutableFile(filePath string) bool {
	info, err := os.Stat(filePath)
	if err != nil || info.IsDir() {
		return false
	}
	if runtime.GOOS == "windows" {
		return true
	}
	return info.Mode()&0o111 != 0
}

func parseCodexVersion(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	firstLine := strings.Split(strings.ReplaceAll(trimmed, "\r\n", "\n"), "\n")[0]
	fields := strings.Fields(firstLine)
	if len(fields) >= 2 {
		return fields[len(fields)-1]
	}
	return firstLine
}
