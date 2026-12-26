package provider

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
)

var ErrUnavailable = errors.New("Codex provider unavailable")

const (
	maxBootstrapBytes   = 64 << 10
	providerKey         = "codex"
	bootstrapProtocolV2 = "plugin-provider-bootstrap/2"
)

type Binding struct {
	Owner          string `json:"owner"`
	DeviceID       string `json:"deviceId"`
	Generation     uint64 `json:"generation"`
	InstallationID string `json:"installationId"`
	CapabilityKey  string `json:"capabilityKey"`
	ReleaseDigest  string `json:"releaseDigest"`
}

type Config struct {
	Protocol                  string            `json:"protocol"`
	Provider                  string            `json:"provider"`
	Binding                   Binding           `json:"binding"`
	ConfigurationSchemaDigest string            `json:"configurationSchemaDigest"`
	ConfigurationVersion      uint64            `json:"configurationVersion"`
	Configuration             map[string]string `json:"configuration"`
	LocalDataDirectory        string            `json:"localDataDirectory"`
	DeploymentChannel         string            `json:"deploymentChannel,omitempty"`
}

func ReadBootstrap() (Config, error) {
	locator := os.Getenv("LIYANLABS_PROVIDER_BOOTSTRAP_FD")
	_ = os.Unsetenv("LIYANLABS_PROVIDER_BOOTSTRAP_FD")
	fdNum, err := strconv.ParseUint(strings.TrimSpace(locator), 10, 64)
	if err != nil || !isValidBootstrapLocator(fdNum) {
		return Config{}, ErrUnavailable
	}
	pipe := os.NewFile(uintptr(fdNum), "plugin-bootstrap")
	if pipe == nil {
		return Config{}, ErrUnavailable
	}
	defer pipe.Close()
	raw, err := io.ReadAll(io.LimitReader(pipe, maxBootstrapBytes+1))
	defer clear(raw)
	if err != nil {
		return Config{}, ErrUnavailable
	}
	return DecodeBootstrap(raw)
}

func DecodeBootstrap(raw []byte) (Config, error) {
	if len(raw) == 0 || len(raw) > maxBootstrapBytes || bytes.ContainsRune(raw, '\n') {
		return Config{}, ErrUnavailable
	}
	var cfg Config
	if strictJSON(raw, &cfg) != nil ||
		cfg.Protocol != bootstrapProtocolV2 ||
		cfg.Provider != providerKey ||
		cfg.Binding.Owner == "" ||
		cfg.Binding.DeviceID == "" ||
		cfg.Binding.Generation == 0 ||
		cfg.Binding.InstallationID == "" ||
		cfg.Binding.CapabilityKey != providerKey ||
		!isValidSHA256Hex(cfg.Binding.ReleaseDigest) ||
		cfg.ConfigurationSchemaDigest != "" ||
		cfg.ConfigurationVersion != 0 ||
		len(cfg.Configuration) != 0 ||
		!isValidDeploymentChannel(cfg.DeploymentChannel) ||
		!isValidLocalDataDirectory(cfg.LocalDataDirectory) {
		return Config{}, ErrUnavailable
	}
	cfg.LocalDataDirectory = filepath.Clean(cfg.LocalDataDirectory)
	return cfg, nil
}

func isValidBootstrapLocator(fdNum uint64) bool {
	if runtime.GOOS == "windows" {
		return fdNum != 0
	}
	return fdNum >= 3
}

func isValidDeploymentChannel(channel string) bool {
	switch channel {
	case "", "dev", "beta", "rc", "stable":
		return true
	default:
		return false
	}
}

func isValidLocalDataDirectory(dir string) bool {
	if dir == "" || strings.ContainsAny(dir, "\x00\r\n") || !filepath.IsAbs(dir) {
		return false
	}
	for _, part := range strings.FieldsFunc(dir, func(ch rune) bool {
		return ch == '/' || ch == '\\'
	}) {
		if part == ".." {
			return false
		}
	}
	return true
}

func isValidSHA256Hex(value string) bool {
	if len(value) != 64 {
		return false
	}
	for _, ch := range value {
		if !((ch >= 'a' && ch <= 'f') || (ch >= '0' && ch <= '9')) {
			return false
		}
	}
	return true
}

func strictJSON(raw []byte, target any) error {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || trimmed[0] != '{' || uniqueJSON(trimmed) != nil {
		return ErrUnavailable
	}
	decoder := json.NewDecoder(bytes.NewReader(trimmed))
	decoder.DisallowUnknownFields()
	decoder.UseNumber()
	if decoder.Decode(target) != nil || !errors.Is(decoder.Decode(&struct{}{}), io.EOF) {
		return ErrUnavailable
	}
	return nil
}

func uniqueJSON(raw []byte) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	var walk func(depth int) error
	walk = func(depth int) error {
		if depth > 64 {
			return ErrUnavailable
		}
		token, err := decoder.Token()
		if err != nil {
			return err
		}
		delimiter, ok := token.(json.Delim)
		if !ok {
			return nil
		}
		switch delimiter {
		case '{':
			seen := map[string]bool{}
			for decoder.More() {
				keyToken, keyErr := decoder.Token()
				keyStr, keyOK := keyToken.(string)
				if keyErr != nil || !keyOK || seen[keyStr] {
					return ErrUnavailable
				}
				seen[keyStr] = true
				if walkErr := walk(depth + 1); walkErr != nil {
					return walkErr
				}
			}
			_, err = decoder.Token()
			return err
		case '[':
			for decoder.More() {
				if walkErr := walk(depth + 1); walkErr != nil {
					return walkErr
				}
			}
			_, err = decoder.Token()
			return err
		default:
			return ErrUnavailable
		}
	}
	if err := walk(0); err != nil {
		return err
	}
	if _, err := decoder.Token(); !errors.Is(err, io.EOF) {
		return ErrUnavailable
	}
	return nil
}
