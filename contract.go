package codex

import _ "embed"

//go:embed tools.json
var embeddedTools []byte

func Tools() []byte {
	return append([]byte(nil), embeddedTools...)
}
