//go:build darwin

package auth

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"os/exec"
	"path/filepath"
	"strings"
)

const darwinKeychainService = "Codex Auth"

func keychainAccountKey(canonicalHomeDir string) string {
	cleaned := filepath.Clean(canonicalHomeDir)
	sum := sha256.Sum256([]byte(cleaned))
	return "cli|" + hex.EncodeToString(sum[:])[:16]
}

func readKeychainAuth(canonicalHomeDir string) ([]byte, error) {
	account := keychainAccountKey(canonicalHomeDir)
	command := exec.Command("/usr/bin/security", "find-generic-password", "-s", darwinKeychainService, "-a", account, "-w")
	output, err := command.Output()
	if err != nil {
		return nil, err
	}
	return bytes.TrimSpace(output), nil
}

func writeKeychainAuth(canonicalHomeDir string, payload []byte) error {
	account := keychainAccountKey(canonicalHomeDir)
	command := exec.Command(
		"/usr/bin/security",
		"add-generic-password",
		"-U",
		"-s", darwinKeychainService,
		"-a", account,
		"-w", strings.TrimSpace(string(payload)),
	)
	return command.Run()
}
