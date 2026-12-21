package discovery

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
)

type HomeKind string

const (
	HomeKindDefault HomeKind = "default"
	HomeKindProfile HomeKind = "profile"
	HomeKindWSL     HomeKind = "wsl"
)

type Home struct {
	HomeID         string
	Label          string
	Kind           HomeKind
	Distro         string
	Dir            string
	CanonicalDir   string
	Config         CodexConfig
	Profiles       []string
	MagpieDetected bool
}

type HomeOptions struct {
	ConfiguredHome string
	IncludeWSL     bool
	Env            EnvSnapshot
}

func DiscoverHomes(ctx context.Context, options HomeOptions) ([]Home, string) {
	env := options.Env
	if env.HomeDir == "" && len(env.Extra) == 0 {
		env = ResolveEnvironment()
	}
	seenCanonical := map[string]struct{}{}
	seenIDs := map[string]struct{}{}
	homes := make([]Home, 0, 8)

	addHome := func(homeID string, label string, kind HomeKind, distro string, rawDir string, allowMissing bool) {
		expanded := env.ExpandHome(rawDir)
		if expanded == "" {
			return
		}
		absDir, err := filepath.Abs(expanded)
		if err != nil {
			absDir = filepath.Clean(expanded)
		}
		if !allowMissing && !looksLikeCodexHome(absDir) {
			return
		}
		canonical := canonicalizePath(absDir)
		dedupKey := pathDedupKey(canonical)
		if _, exists := seenCanonical[dedupKey]; exists {
			return
		}
		finalID := uniqueHomeID(homeID, seenIDs)
		seenCanonical[dedupKey] = struct{}{}
		seenIDs[finalID] = struct{}{}
		cfg := ParseCodexConfig(absDir)
		homes = append(homes, Home{
			HomeID:         finalID,
			Label:          label,
			Kind:           kind,
			Distro:         distro,
			Dir:            absDir,
			CanonicalDir:   canonical,
			Config:         cfg,
			Profiles:       cfg.ProfileNames(),
			MagpieDetected: cfg.HasMagpieSignal(absDir, env),
		})
	}

	configured := strings.TrimSpace(options.ConfiguredHome)
	if configured != "" {
		addHome("configured", "Configured Codex Home", HomeKindDefault, "", configured, true)
	}
	if env.CodexHomeEnv != "" {
		addHome("default", "Default Codex Home", HomeKindDefault, "", env.CodexHomeEnv, true)
	}
	if env.HomeDir != "" {
		defaultDotCodex := filepath.Join(env.HomeDir, ".codex")
		addHome("default", "Default Codex Home", HomeKindDefault, "", defaultDotCodex, len(homes) == 0)

		scanSiblingHomes(env.HomeDir, func(slug string, label string, dirPath string) {
			addHome("profile:"+slug, label, HomeKindProfile, "", dirPath, false)
		})
	}
	if len(homes) > 0 {
		scanNestedProfileDirs(homes[0].Dir, func(slug string, label string, dirPath string) {
			addHome("profile:"+slug, label, HomeKindProfile, "", dirPath, false)
		})
	}
	if options.IncludeWSL {
		for _, wslHome := range DiscoverWSLHomes(ctx, env) {
			slug := sanitizeSlug(wslHome.Distro)
			if wslHome.User != "" {
				slug = slug + "-" + sanitizeSlug(wslHome.User)
			}
			label := "WSL · " + wslHome.Distro
			if wslHome.User != "" {
				label = label + " (" + wslHome.User + ")"
			}
			addHome("wsl:"+slug, label, HomeKindWSL, wslHome.Distro, wslHome.Path, false)
		}
	}
	defaultHomeID := ""
	if len(homes) > 0 {
		defaultHomeID = homes[0].HomeID
	}
	return homes, defaultHomeID
}

func scanSiblingHomes(userHome string, visit func(slug string, label string, dirPath string)) {
	entries, err := os.ReadDir(userHome)
	if err != nil {
		return
	}
	sort.Slice(entries, func(leftIdx int, rightIdx int) bool {
		return entries[leftIdx].Name() < entries[rightIdx].Name()
	})
	for _, entry := range entries {
		name := entry.Name()
		lower := strings.ToLower(name)
		if lower == ".codex" {
			continue
		}
		if !strings.HasPrefix(lower, ".codex-") && !strings.HasPrefix(lower, ".codex_") && !strings.HasPrefix(lower, ".codex.") {
			continue
		}
		fullPath := filepath.Join(userHome, name)
		if !isDirectoryOrSymlinkDir(fullPath) {
			continue
		}
		suffix := strings.TrimLeft(name[len(".codex"):], "-_.")
		if suffix == "" {
			suffix = name
		}
		visit(sanitizeSlug(suffix), suffix, fullPath)
	}
}

func scanNestedProfileDirs(baseCodexDir string, visit func(slug string, label string, dirPath string)) {
	entries, err := os.ReadDir(baseCodexDir)
	if err != nil {
		return
	}
	skipNames := map[string]bool{
		"sessions":          true,
		"archived_sessions": true,
		"sqlite":            true,
		"skills":            true,
		"prompts":           true,
		"rules":             true,
		"log":               true,
		"logs":              true,
		"tmp":               true,
		"cache":             true,
		"worktrees":         true,
		"plugins":           true,
		"memories":          true,
		"shell_snapshots":   true,
		"vendor_imports":    true,
	}
	for _, entry := range entries {
		name := entry.Name()
		lower := strings.ToLower(name)
		if strings.HasPrefix(name, ".") || skipNames[lower] {
			continue
		}
		fullPath := filepath.Join(baseCodexDir, name)
		if !isDirectoryOrSymlinkDir(fullPath) {
			continue
		}
		if looksLikeCodexHome(fullPath) {
			visit(sanitizeSlug(name), name, fullPath)
		}
	}
}

func looksLikeCodexHome(dirPath string) bool {
	if !isDirectoryOrSymlinkDir(dirPath) {
		return false
	}
	markers := []string{"auth.json", "config.toml", "state_5.sqlite", "sessions", "session_index.jsonl"}
	for _, marker := range markers {
		if _, err := os.Stat(filepath.Join(dirPath, marker)); err == nil {
			return true
		}
	}
	return false
}

func isDirectoryOrSymlinkDir(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}

func canonicalizePath(path string) string {
	if resolved, err := filepath.EvalSymlinks(path); err == nil && resolved != "" {
		return filepath.Clean(resolved)
	}
	return filepath.Clean(path)
}

func pathDedupKey(path string) string {
	cleaned := filepath.Clean(path)
	if runtime.GOOS == "windows" {
		return strings.ToLower(cleaned)
	}
	return cleaned
}

func sanitizeSlug(raw string) string {
	var builder strings.Builder
	lastDash := false
	for _, ch := range strings.ToLower(strings.TrimSpace(raw)) {
		isAlphaNum := (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')
		if isAlphaNum {
			builder.WriteRune(ch)
			lastDash = false
			continue
		}
		if !lastDash && builder.Len() > 0 {
			builder.WriteByte('-')
			lastDash = true
		}
	}
	slug := strings.TrimRight(builder.String(), "-")
	if slug == "" {
		return "home"
	}
	return slug
}

func uniqueHomeID(candidate string, seen map[string]struct{}) string {
	if _, exists := seen[candidate]; !exists {
		return candidate
	}
	for suffix := 2; suffix < 1000; suffix++ {
		next := candidate + "-" + intToString(suffix)
		if _, exists := seen[next]; !exists {
			return next
		}
	}
	return candidate + "-extra"
}

func intToString(val int) string {
	if val == 0 {
		return "0"
	}
	digits := [20]byte{}
	pos := len(digits)
	for val > 0 {
		pos--
		digits[pos] = byte('0' + val%10)
		val /= 10
	}
	return string(digits[pos:])
}
