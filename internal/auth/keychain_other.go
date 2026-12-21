//go:build !darwin

package auth

func readKeychainAuth(canonicalHomeDir string) ([]byte, error) {
	return nil, errKeychainUnsupported
}

func writeKeychainAuth(canonicalHomeDir string, payload []byte) error {
	return errKeychainUnsupported
}
