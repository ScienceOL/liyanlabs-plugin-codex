//go:build windows

package discovery

import (
	"os"
	"os/user"
	"path/filepath"
	"strings"

	"golang.org/x/sys/windows/registry"
)

func hydratePlatformEnvironment(snapshot *EnvSnapshot) {
	userEnv := readWindowsEnvKey(registry.CURRENT_USER, `Environment`)
	systemEnv := readWindowsEnvKey(registry.LOCAL_MACHINE, `SYSTEM\CurrentControlSet\Control\Session Manager\Environment`)

	lookup := func(key string) string {
		return firstNonEmpty(
			os.Getenv(key),
			userEnv[strings.ToUpper(key)],
			systemEnv[strings.ToUpper(key)],
		)
	}

	if snapshot.HomeDir == "" {
		snapshot.HomeDir = lookup("USERPROFILE")
	}
	snapshot.CodexHomeEnv = expandWindowsEnv(lookup("CODEX_HOME"), snapshot.HomeDir, userEnv, systemEnv)
	snapshot.HTTPProxy = firstNonEmpty(lookup("HTTP_PROXY"), lookup("http_proxy"))
	snapshot.HTTPSProxy = firstNonEmpty(lookup("HTTPS_PROXY"), lookup("https_proxy"))
	snapshot.AllProxy = firstNonEmpty(lookup("ALL_PROXY"), lookup("all_proxy"))
	snapshot.NoProxy = firstNonEmpty(lookup("NO_PROXY"), lookup("no_proxy"))
	if snapshot.HTTPProxy == "" && snapshot.HTTPSProxy == "" && snapshot.AllProxy == "" {
		winHTTP, winHTTPS, winAll, winNoProxy := readWindowsSystemProxy()
		snapshot.HTTPProxy = winHTTP
		snapshot.HTTPSProxy = winHTTPS
		snapshot.AllProxy = winAll
		if snapshot.NoProxy == "" {
			snapshot.NoProxy = winNoProxy
		}
	}

	snapshot.AppData = firstNonEmpty(os.Getenv("APPDATA"), expandWindowsEnv(userEnv["APPDATA"], snapshot.HomeDir, userEnv, systemEnv))
	if snapshot.AppData == "" && snapshot.HomeDir != "" {
		snapshot.AppData = filepath.Join(snapshot.HomeDir, "AppData", "Roaming")
	}
	snapshot.LocalAppData = firstNonEmpty(os.Getenv("LOCALAPPDATA"), expandWindowsEnv(userEnv["LOCALAPPDATA"], snapshot.HomeDir, userEnv, systemEnv))
	if snapshot.LocalAppData == "" && snapshot.HomeDir != "" {
		snapshot.LocalAppData = filepath.Join(snapshot.HomeDir, "AppData", "Local")
	}
	snapshot.TempDir = firstNonEmpty(
		os.Getenv("TEMP"),
		os.Getenv("TMP"),
		expandWindowsEnv(userEnv["TEMP"], snapshot.HomeDir, userEnv, systemEnv),
		expandWindowsEnv(userEnv["TMP"], snapshot.HomeDir, userEnv, systemEnv),
		fallbackLocalTempDir(snapshot.LocalAppData),
		os.TempDir(),
	)

	extraDirs := []string{}
	if snapshot.AppData != "" {
		extraDirs = append(extraDirs, filepath.Join(snapshot.AppData, "npm"))
	}
	if snapshot.HomeDir != "" {
		extraDirs = append(extraDirs,
			filepath.Join(snapshot.HomeDir, ".cargo", "bin"),
			filepath.Join(snapshot.HomeDir, ".local", "bin"),
			filepath.Join(snapshot.HomeDir, "scoop", "shims"),
		)
	}
	if snapshot.LocalAppData != "" {
		extraDirs = append(extraDirs, filepath.Join(snapshot.LocalAppData, "Microsoft", "WinGet", "Links"))
	}
	userPath := expandWindowsEnv(userEnv["PATH"], snapshot.HomeDir, userEnv, systemEnv)
	systemPath := expandWindowsEnv(systemEnv["PATH"], snapshot.HomeDir, userEnv, systemEnv)
	snapshot.Path = mergePathLists(
		os.Getenv("PATH"),
		userPath,
		systemPath,
		strings.Join(extraDirs, string(os.PathListSeparator)),
	)

	for _, passKey := range []string{"SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "PATHEXT", "PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMDATA", "USERNAME", "HOMEDRIVE", "HOMEPATH"} {
		if val := lookup(passKey); val != "" {
			snapshot.Extra[passKey] = expandWindowsEnv(val, snapshot.HomeDir, userEnv, systemEnv)
		}
	}
	systemRoot := firstNonEmpty(snapshot.Extra["SYSTEMROOT"], os.Getenv("SystemRoot"))
	if snapshot.Extra["SYSTEMDRIVE"] == "" {
		if vol := filepath.VolumeName(systemRoot); vol != "" {
			snapshot.Extra["SYSTEMDRIVE"] = vol
		}
	}
	if snapshot.Extra["USERNAME"] == "" {
		if currentUser, err := user.Current(); err == nil {
			name := strings.TrimSpace(currentUser.Username)
			if slashIdx := strings.LastIndexAny(name, `\/`); slashIdx >= 0 {
				name = name[slashIdx+1:]
			}
			if name != "" {
				snapshot.Extra["USERNAME"] = name
			}
		}
	}
	if snapshot.HomeDir != "" {
		if vol := filepath.VolumeName(snapshot.HomeDir); vol != "" {
			if snapshot.Extra["HOMEDRIVE"] == "" {
				snapshot.Extra["HOMEDRIVE"] = vol
			}
			if snapshot.Extra["HOMEPATH"] == "" {
				homePath := strings.TrimPrefix(snapshot.HomeDir, vol)
				if homePath != "" {
					snapshot.Extra["HOMEPATH"] = homePath
				}
			}
		}
	}
}

func fallbackLocalTempDir(localAppData string) string {
	if localAppData == "" {
		return ""
	}
	return filepath.Join(localAppData, "Temp")
}

func readWindowsSystemProxy() (httpProxy string, httpsProxy string, allProxy string, noProxy string) {
	regKey, err := registry.OpenKey(registry.CURRENT_USER, `Software\Microsoft\Windows\CurrentVersion\Internet Settings`, registry.QUERY_VALUE)
	if err != nil {
		return "", "", "", ""
	}
	defer regKey.Close()
	enabled, _, err := regKey.GetIntegerValue("ProxyEnable")
	if err != nil || enabled == 0 {
		return "", "", "", ""
	}
	server, _, err := regKey.GetStringValue("ProxyServer")
	if err != nil || strings.TrimSpace(server) == "" {
		return "", "", "", ""
	}
	override, _, _ := regKey.GetStringValue("ProxyOverride")
	httpProxy, httpsProxy, allProxy = parseWindowsProxyServer(server)
	return httpProxy, httpsProxy, allProxy, strings.TrimSpace(override)
}

func parseWindowsProxyServer(raw string) (httpProxy string, httpsProxy string, allProxy string) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", "", ""
	}
	if !strings.Contains(trimmed, "=") {
		normalized := trimmed
		if !strings.Contains(normalized, "://") {
			normalized = "http://" + normalized
		}
		return normalized, normalized, normalized
	}
	for _, part := range strings.Split(trimmed, ";") {
		eqIdx := strings.IndexByte(part, '=')
		if eqIdx <= 0 {
			continue
		}
		scheme := strings.ToLower(strings.TrimSpace(part[:eqIdx]))
		target := strings.TrimSpace(part[eqIdx+1:])
		if target == "" {
			continue
		}
		switch scheme {
		case "http":
			if !strings.Contains(target, "://") {
				target = "http://" + target
			}
			httpProxy = target
		case "https":
			if !strings.Contains(target, "://") {
				target = "http://" + target
			}
			httpsProxy = target
		case "socks":
			if !strings.Contains(target, "://") {
				target = "socks5://" + target
			}
			allProxy = target
		}
	}
	return httpProxy, httpsProxy, allProxy
}

func readWindowsEnvKey(root registry.Key, subPath string) map[string]string {
	values := map[string]string{}
	regKey, err := registry.OpenKey(root, subPath, registry.QUERY_VALUE)
	if err != nil {
		return values
	}
	defer regKey.Close()
	names, err := regKey.ReadValueNames(0)
	if err != nil {
		return values
	}
	for _, name := range names {
		val, _, err := regKey.GetStringValue(name)
		if err != nil {
			continue
		}
		values[strings.ToUpper(name)] = val
	}
	return values
}

func expandWindowsEnv(raw string, homeDir string, userEnv map[string]string, systemEnv map[string]string) string {
	if !strings.Contains(raw, "%") {
		return raw
	}
	expanded := raw
	replacements := map[string]string{
		"USERPROFILE":  homeDir,
		"SYSTEMROOT":   firstNonEmpty(os.Getenv("SystemRoot"), `C:\Windows`),
		"WINDIR":       firstNonEmpty(os.Getenv("WINDIR"), `C:\Windows`),
		"APPDATA":      firstNonEmpty(os.Getenv("APPDATA"), filepath.Join(homeDir, "AppData", "Roaming")),
		"LOCALAPPDATA": firstNonEmpty(os.Getenv("LOCALAPPDATA"), filepath.Join(homeDir, "AppData", "Local")),
	}
	for key, val := range systemEnv {
		if _, exists := replacements[key]; !exists && !strings.Contains(val, "%") {
			replacements[key] = val
		}
	}
	for key, val := range userEnv {
		if !strings.Contains(val, "%") {
			replacements[key] = val
		}
	}
	for key, val := range replacements {
		if val == "" {
			continue
		}
		expanded = replaceCaseInsensitive(expanded, "%"+key+"%", val)
	}
	return expanded
}

func replaceCaseInsensitive(source string, token string, replacement string) string {
	lowerSource := strings.ToLower(source)
	lowerToken := strings.ToLower(token)
	var builder strings.Builder
	cursor := 0
	for {
		matchIdx := strings.Index(lowerSource[cursor:], lowerToken)
		if matchIdx < 0 {
			builder.WriteString(source[cursor:])
			return builder.String()
		}
		builder.WriteString(source[cursor : cursor+matchIdx])
		builder.WriteString(replacement)
		cursor += matchIdx + len(token)
	}
}
