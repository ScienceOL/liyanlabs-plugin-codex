package auth

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

var errKeychainUnsupported = errors.New("keychain storage unsupported on this platform")

type AuthMode string

const (
	AuthModeNone    AuthMode = "none"
	AuthModeChatGPT AuthMode = "chatgpt"
	AuthModeAPIKey  AuthMode = "api_key"
)

type TokenSet struct {
	IDToken      string `json:"id_token,omitempty"`
	AccessToken  string `json:"access_token,omitempty"`
	RefreshToken string `json:"refresh_token,omitempty"`
	AccountID    string `json:"account_id,omitempty"`
}

type AuthFile struct {
	AuthMode     string    `json:"auth_mode,omitempty"`
	OpenAIAPIKey *string   `json:"OPENAI_API_KEY,omitempty"`
	Tokens       *TokenSet `json:"tokens,omitempty"`
	LastRefresh  string    `json:"last_refresh,omitempty"`
}

type Credentials struct {
	Mode         AuthMode
	AccessToken  string
	RefreshToken string
	IDToken      string
	AccountID    string
	HasAPIKey    bool
	LastRefresh  string
	Claims       JWTClaims
	StorageKind  string
}

func LoadCredentials(homeDir string, canonicalHomeDir string, storeMode string) (Credentials, error) {
	raw, storageKind, err := readRawAuth(homeDir, canonicalHomeDir, storeMode)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) || errors.Is(err, errKeychainUnsupported) {
			return Credentials{Mode: AuthModeNone}, nil
		}
		return Credentials{Mode: AuthModeNone}, err
	}
	return parseAuthJSON(raw, storageKind)
}

func SaveCredentials(homeDir string, canonicalHomeDir string, storeMode string, fileDoc AuthFile) error {
	if strings.TrimSpace(homeDir) == "" {
		return errors.New("codex home directory is empty")
	}
	if err := os.MkdirAll(homeDir, 0o700); err != nil {
		return err
	}
	encoded, err := json.MarshalIndent(fileDoc, "", "  ")
	if err != nil {
		return err
	}
	encoded = append(encoded, '\n')
	normalizedMode := strings.ToLower(strings.TrimSpace(storeMode))
	if runtime.GOOS == "darwin" && normalizedMode == "keyring" {
		return writeKeychainAuth(canonicalHomeDir, encoded)
	}
	if err := writeFileAtomic(filepath.Join(homeDir, "auth.json"), encoded, 0o600); err != nil {
		return err
	}
	if runtime.GOOS == "darwin" && normalizedMode == "auto" {
		_ = writeKeychainAuth(canonicalHomeDir, encoded)
	}
	return nil
}

func WithAuthLock(homeDir string, waitTimeout time.Duration, fn func() error) error {
	if strings.TrimSpace(homeDir) == "" {
		return fn()
	}
	if err := os.MkdirAll(homeDir, 0o700); err != nil {
		return err
	}
	lockPath := filepath.Join(homeDir, "auth.lock")
	deadline := time.Now().Add(waitTimeout)
	for {
		lockFile, err := os.OpenFile(lockPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
		if err == nil {
			_, _ = lockFile.WriteString(time.Now().UTC().Format(time.RFC3339Nano))
			_ = lockFile.Close()
			defer os.Remove(lockPath)
			return fn()
		}
		if info, statErr := os.Stat(lockPath); statErr == nil {
			if time.Since(info.ModTime()) > 30*time.Second {
				_ = os.Remove(lockPath)
				continue
			}
		}
		if time.Now().After(deadline) {
			return errors.New("timed out waiting for auth.lock")
		}
		time.Sleep(35 * time.Millisecond)
	}
}

func readRawAuth(homeDir string, canonicalHomeDir string, storeMode string) ([]byte, string, error) {
	normalizedMode := strings.ToLower(strings.TrimSpace(storeMode))
	authFilePath := filepath.Join(homeDir, "auth.json")
	if runtime.GOOS == "darwin" && (normalizedMode == "keyring" || normalizedMode == "auto" || normalizedMode == "") {
		if raw, err := readKeychainAuth(canonicalHomeDir); err == nil && len(raw) > 0 {
			return raw, "keyring", nil
		}
		if normalizedMode == "keyring" {
			return nil, "", os.ErrNotExist
		}
	}
	raw, err := os.ReadFile(authFilePath)
	if err != nil {
		return nil, "", err
	}
	return raw, "file", nil
}

func parseAuthJSON(raw []byte, storageKind string) (Credentials, error) {
	var doc AuthFile
	if err := json.Unmarshal(raw, &doc); err != nil {
		return Credentials{Mode: AuthModeNone}, err
	}
	creds := Credentials{
		Mode:        AuthModeNone,
		LastRefresh: strings.TrimSpace(doc.LastRefresh),
		StorageKind: storageKind,
	}
	if doc.Tokens != nil {
		creds.AccessToken = strings.TrimSpace(doc.Tokens.AccessToken)
		creds.RefreshToken = strings.TrimSpace(doc.Tokens.RefreshToken)
		creds.IDToken = strings.TrimSpace(doc.Tokens.IDToken)
		creds.AccountID = strings.TrimSpace(doc.Tokens.AccountID)
	}
	if doc.OpenAIAPIKey != nil && strings.TrimSpace(*doc.OpenAIAPIKey) != "" {
		creds.HasAPIKey = true
	}
	creds.Claims = ParseJWTClaims(creds.IDToken, creds.AccessToken)
	if creds.AccountID == "" {
		creds.AccountID = creds.Claims.AccountID
	}
	normalizedAuthMode := strings.ToLower(strings.TrimSpace(doc.AuthMode))
	switch {
	case creds.AccessToken != "" || creds.RefreshToken != "":
		creds.Mode = AuthModeChatGPT
	case normalizedAuthMode == "apikey" || normalizedAuthMode == "api_key" || creds.HasAPIKey:
		creds.Mode = AuthModeAPIKey
	default:
		creds.Mode = AuthModeNone
	}
	return creds, nil
}

func writeFileAtomic(targetPath string, content []byte, perm os.FileMode) error {
	dirPath := filepath.Dir(targetPath)
	tempFile, err := os.CreateTemp(dirPath, ".auth-*.tmp")
	if err != nil {
		return err
	}
	tempPath := tempFile.Name()
	cleanup := true
	defer func() {
		if cleanup {
			_ = os.Remove(tempPath)
		}
	}()
	if _, err := tempFile.Write(content); err != nil {
		_ = tempFile.Close()
		return err
	}
	if err := tempFile.Chmod(perm); err != nil && runtime.GOOS != "windows" {
		_ = tempFile.Close()
		return err
	}
	if err := tempFile.Close(); err != nil {
		return err
	}
	if err := os.Rename(tempPath, targetPath); err != nil {
		if runtime.GOOS == "windows" {
			_ = os.Remove(targetPath)
			if retryErr := os.Rename(tempPath, targetPath); retryErr != nil {
				return retryErr
			}
		} else {
			return err
		}
	}
	cleanup = false
	return nil
}
