//go:build windows

package discovery

import (
	"bytes"
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf16"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/process"
)

type WSLHome struct {
	Distro string
	User   string
	Path   string
}

func DiscoverWSLHomes(ctx context.Context, env EnvSnapshot) []WSLHome {
	probeCtx, cancel := context.WithTimeout(ctx, 1800*time.Millisecond)
	defer cancel()

	wslBinary := resolveWSLBinary(env)
	command := exec.CommandContext(probeCtx, wslBinary, "--list", "--running", "--quiet")
	command.Env = env.ChildEnv("")
	process.PrepareCommand(command)
	output, err := command.Output()
	if err != nil || len(output) == 0 {
		return nil
	}
	text := decodeWSLOutput(output)
	distros := parseWSLDistros(text)
	homes := make([]WSLHome, 0, len(distros))
	for _, distro := range distros {
		for _, rootPrefix := range []string{`\\wsl.localhost\`, `\\wsl$\`} {
			homeRoot := rootPrefix + distro + `\home`
			entries, readErr := os.ReadDir(homeRoot)
			if readErr != nil {
				continue
			}
			foundInPrefix := false
			for _, entry := range entries {
				if !entry.IsDir() {
					continue
				}
				candidate := filepath.Join(homeRoot, entry.Name(), ".codex")
				if looksLikeCodexHome(candidate) {
					homes = append(homes, WSLHome{
						Distro: distro,
						User:   entry.Name(),
						Path:   candidate,
					})
					foundInPrefix = true
				}
			}
			if foundInPrefix {
				break
			}
		}
	}
	return homes
}

func resolveWSLBinary(env EnvSnapshot) string {
	systemRoot := firstNonEmpty(os.Getenv("SystemRoot"), env.Extra["SYSTEMROOT"], `C:\Windows`)
	systemCandidate := filepath.Join(systemRoot, "System32", "wsl.exe")
	if isExecutableFile(systemCandidate) {
		return systemCandidate
	}
	if found := lookupInPath("wsl.exe", env.Path); found != "" {
		return found
	}
	return "wsl.exe"
}

func decodeWSLOutput(raw []byte) string {
	if len(raw) >= 2 && (bytes.IndexByte(raw, 0) >= 0) {
		start := 0
		if raw[0] == 0xFF && raw[1] == 0xFE {
			start = 2
		}
		pairs := make([]uint16, 0, (len(raw)-start)/2)
		for idx := start; idx+1 < len(raw); idx += 2 {
			pairs = append(pairs, uint16(raw[idx])|uint16(raw[idx+1])<<8)
		}
		return string(utf16.Decode(pairs))
	}
	return string(raw)
}

func parseWSLDistros(text string) []string {
	lines := strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")
	result := make([]string, 0, len(lines))
	seen := map[string]struct{}{}
	for _, line := range lines {
		name := strings.TrimSpace(strings.Trim(line, "\x00\ufeff"))
		if name == "" || strings.HasPrefix(strings.ToLower(name), "docker-desktop") {
			continue
		}
		if _, exists := seen[name]; exists {
			continue
		}
		seen[name] = struct{}{}
		result = append(result, name)
	}
	return result
}
