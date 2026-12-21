package codex

import _ "embed"

//go:embed tools.json
var embeddedTools []byte

//go:embed configuration.json
var embeddedConfiguration []byte

func Tools() []byte {
	return append([]byte(nil), embeddedTools...)
}

func Configuration() []byte {
	return append([]byte(nil), embeddedConfiguration...)
}
