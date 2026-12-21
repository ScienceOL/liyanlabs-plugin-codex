//go:build !windows

package discovery

import (
	"os"
	"path/filepath"
)

func hydratePlatformEnvironment(snapshot *EnvSnapshot) {
	defaults := []string{
		"/opt/homebrew/bin",
		"/usr/local/bin",
		"/usr/bin",
		"/bin",
	}
	if snapshot.HomeDir != "" {
		defaults = append([]string{
			filepath.Join(snapshot.HomeDir, ".local", "bin"),
			filepath.Join(snapshot.HomeDir, ".npm-global", "bin"),
			filepath.Join(snapshot.HomeDir, ".cargo", "bin"),
			filepath.Join(snapshot.HomeDir, ".volta", "bin"),
			filepath.Join(snapshot.HomeDir, ".nvm", "current", "bin"),
		}, defaults...)
	}
	snapshot.Path = mergePathLists(os.Getenv("PATH"), joinPathList(defaults))
	snapshot.TempDir = firstNonEmpty(os.Getenv("TMPDIR"), os.TempDir())
}

func joinPathList(entries []string) string {
	combined := ""
	for idx, entry := range entries {
		if idx > 0 {
			combined += string(os.PathListSeparator)
		}
		combined += entry
	}
	return combined
}
