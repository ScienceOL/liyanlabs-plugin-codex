package usage

import (
	"context"
	"encoding/json"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
)

type MagpieStatus struct {
	Detected          bool
	GatewayConfigured bool
	GatewayReachable  bool
	BaseURL           string
	QuotaSyncedAt     string
}

func InspectMagpie(ctx context.Context, home discovery.Home, env discovery.EnvSnapshot, accountID string) (MagpieStatus, *WHAMSnapshot) {
	gatewayURL := home.Config.MagpieGatewayURL()
	status := MagpieStatus{
		Detected:          home.MagpieDetected || gatewayURL != "",
		GatewayConfigured: gatewayURL != "",
		BaseURL:           gatewayURL,
	}
	if gatewayURL != "" {
		status.GatewayReachable = probeGatewayReachable(ctx, gatewayURL)
	}
	syncedAt, fallbackSnapshot := readMagpieQuotas(env, accountID)
	if syncedAt != "" {
		status.Detected = true
		status.QuotaSyncedAt = syncedAt
	}
	return status, fallbackSnapshot
}

func probeGatewayReachable(ctx context.Context, rawURL string) bool {
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed.Host == "" {
		return false
	}
	hostPort := parsed.Host
	if !strings.Contains(hostPort, ":") {
		if parsed.Scheme == "https" {
			hostPort += ":443"
		} else {
			hostPort += ":80"
		}
	}
	dialer := &net.Dialer{Timeout: 400 * time.Millisecond}
	conn, err := dialer.DialContext(ctx, "tcp", hostPort)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

func readMagpieQuotas(env discovery.EnvSnapshot, accountID string) (string, *WHAMSnapshot) {
	for _, dirPath := range discovery.MagpieConfigDirs(env) {
		quotaPath := filepath.Join(dirPath, "quotas.json")
		raw, err := os.ReadFile(quotaPath)
		if err != nil {
			continue
		}
		info, _ := os.Stat(quotaPath)
		fallbackTime := ""
		if info != nil {
			fallbackTime = info.ModTime().UTC().Format(time.RFC3339)
		}
		var doc map[string]json.RawMessage
		if err := json.Unmarshal(raw, &doc); err != nil {
			return fallbackTime, nil
		}
		var matchedRaw json.RawMessage
		if accountID != "" {
			for key, entryRaw := range doc {
				if strings.Contains(key, accountID) {
					matchedRaw = entryRaw
					break
				}
			}
		}
		if len(matchedRaw) == 0 {
			for _, entryRaw := range doc {
				matchedRaw = entryRaw
				break
			}
		}
		if len(matchedRaw) == 0 {
			return fallbackTime, nil
		}
		var entry struct {
			UpdatedAt string          `json:"updated_at"`
			FetchedAt string          `json:"fetched_at"`
			Usage     json.RawMessage `json:"usage"`
		}
		if json.Unmarshal(matchedRaw, &entry) == nil {
			syncedAt := strings.TrimSpace(entry.UpdatedAt)
			if syncedAt == "" {
				syncedAt = strings.TrimSpace(entry.FetchedAt)
			}
			if syncedAt == "" {
				syncedAt = fallbackTime
			}
			candidate := matchedRaw
			if len(entry.Usage) > 0 && string(entry.Usage) != "null" {
				candidate = entry.Usage
			}
			if parsed, parseErr := parseWHAMUsagePayload(candidate); parseErr == nil && (parsed.RateLimits != nil || parsed.PlanType != "") {
				return syncedAt, &parsed
			}
			return syncedAt, nil
		}
		return fallbackTime, nil
	}
	return "", nil
}
