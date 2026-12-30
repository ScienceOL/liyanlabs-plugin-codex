package sessions

import (
	"encoding/json"
	"strconv"
	"strings"
	"unicode/utf8"
)

func extractUserMessageFromResponseItem(payload json.RawMessage) string {
	var item struct {
		Type    string          `json:"type"`
		Role    string          `json:"role"`
		Content json.RawMessage `json:"content"`
	}
	if json.Unmarshal(payload, &item) != nil || item.Type != "message" || item.Role != "user" {
		return ""
	}
	return normalizeUserMessageText(extractMessageContentText(item.Content))
}

func extractMessageContentText(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var plain string
	if json.Unmarshal(raw, &plain) == nil {
		return strings.TrimSpace(plain)
	}
	var parts []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	if json.Unmarshal(raw, &parts) != nil {
		return ""
	}
	segments := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part.Text); trimmed != "" {
			segments = append(segments, trimmed)
		}
	}
	return strings.Join(segments, "\n")
}

func extractReasoningSummary(summaryRaw json.RawMessage, contentRaw json.RawMessage) string {
	text := extractMessageContentText(summaryRaw)
	if text != "" {
		return text
	}
	return extractMessageContentText(contentRaw)
}

func isBoilerplateUserContext(text string) bool {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		return true
	}
	for _, prefix := range []string{
		"# AGENTS.md instructions",
		"<environment_context>",
		"<INSTRUCTIONS>",
		"<permissions ",
		"<app-context>",
		"<collaboration_mode>",
		"<turn_aborted>",
	} {
		if strings.HasPrefix(trimmed, prefix) {
			return true
		}
	}
	return false
}

// normalizeUserMessageText filters injected system boilerplate and unwraps
// Codex Desktop's "# Files mentioned by the user: ... ## My request:" envelope
// along with local temporary <image ...></image> path tags.
func normalizeUserMessageText(text string) string {
	trimmed := strings.TrimSpace(text)
	if isBoilerplateUserContext(trimmed) {
		return ""
	}
	if strings.HasPrefix(trimmed, "# Files mentioned by the user:") {
		const marker = "## My request:"
		if idx := strings.Index(trimmed, marker); idx >= 0 {
			trimmed = strings.TrimSpace(trimmed[idx+len(marker):])
		} else {
			return ""
		}
	}
	cleaned, imageCount := stripCodexImageTags(trimmed)
	if cleaned != "" {
		return cleaned
	}
	if imageCount == 1 {
		return "[Image attachment]"
	}
	if imageCount > 1 {
		return "[" + strconv.Itoa(imageCount) + " image attachments]"
	}
	return ""
}

func stripCodexImageTags(text string) (string, int) {
	if !strings.Contains(text, "<image ") && !strings.Contains(text, "</image>") {
		return strings.TrimSpace(text), 0
	}
	var builder strings.Builder
	builder.Grow(len(text))
	imageCount := 0
	rest := text
	for {
		openIdx := strings.Index(rest, "<image ")
		if openIdx < 0 {
			builder.WriteString(rest)
			break
		}
		builder.WriteString(rest[:openIdx])
		afterOpen := rest[openIdx:]
		closeTagEnd := strings.Index(afterOpen, ">")
		if closeTagEnd < 0 {
			builder.WriteString(afterOpen)
			break
		}
		imageCount++
		afterTag := afterOpen[closeTagEnd+1:]
		if endIdx := strings.Index(afterTag, "</image>"); endIdx >= 0 && strings.TrimSpace(afterTag[:endIdx]) == "" {
			rest = afterTag[endIdx+len("</image>"):]
		} else {
			rest = afterTag
		}
	}
	return strings.TrimSpace(builder.String()), imageCount
}

func hasAssistantOutput(turn *ThreadTurn) bool {
	for _, item := range turn.Items {
		if item.Type == "agent_message" || item.Type == "command" || item.Type == "tool_call" {
			return true
		}
	}
	return false
}

func buildFunctionCallItem(name string, rawArgs string, itemID string) TurnItem {
	var parsedArgs map[string]any
	_ = json.Unmarshal([]byte(rawArgs), &parsedArgs)
	lowerName := strings.ToLower(strings.TrimSpace(name))
	if lowerName == "exec_command" || lowerName == "shell" || lowerName == "shell_command" || lowerName == "container.exec" {
		cmdText := ""
		if parsedArgs != nil {
			if cmdStr, ok := parsedArgs["cmd"].(string); ok {
				cmdText = cmdStr
			} else if cmdStr, ok := parsedArgs["command"].(string); ok {
				cmdText = cmdStr
			} else if cmdList, ok := parsedArgs["command"].([]any); ok {
				parts := make([]string, 0, len(cmdList))
				for _, part := range cmdList {
					if strPart, ok := part.(string); ok {
						parts = append(parts, strPart)
					}
				}
				cmdText = strings.Join(parts, " ")
			}
		}
		return TurnItem{
			ID:      itemID,
			Type:    "command",
			Command: boundString(cmdText, 1024),
			Status:  "completed",
		}
	}
	var argVal any = boundString(rawArgs, 2048)
	if parsedArgs != nil {
		argVal = parsedArgs
	}
	return TurnItem{
		ID:        itemID,
		Type:      "tool_call",
		ToolName:  name,
		Arguments: argVal,
		Status:    "completed",
	}
}

func buildCustomToolItem(name string, rawInput string, itemID string) TurnItem {
	if strings.EqualFold(strings.TrimSpace(name), "apply_patch") {
		return TurnItem{
			ID:     itemID,
			Type:   "file_change",
			Path:   extractApplyPatchPaths(rawInput),
			Diff:   boundString(rawInput, maxItemDiffBytes),
			Status: "completed",
		}
	}
	return TurnItem{
		ID:        itemID,
		Type:      "tool_call",
		ToolName:  name,
		Arguments: boundString(rawInput, 2048),
		Status:    "completed",
	}
}

func extractApplyPatchPaths(patchText string) string {
	paths := make([]string, 0, 4)
	seen := map[string]struct{}{}
	for _, rawLine := range strings.Split(patchText, "\n") {
		line := strings.TrimSpace(rawLine)
		for _, prefix := range []string{"*** Update File: ", "*** Add File: ", "*** Delete File: ", "*** Move to: "} {
			if strings.HasPrefix(line, prefix) {
				candidate := strings.TrimSpace(strings.TrimPrefix(line, prefix))
				if candidate != "" {
					if _, dup := seen[candidate]; !dup {
						seen[candidate] = struct{}{}
						paths = append(paths, candidate)
					}
				}
				break
			}
		}
	}
	if len(paths) == 0 {
		return ""
	}
	if len(paths) == 1 {
		return paths[0]
	}
	return paths[0] + " (+" + strconv.Itoa(len(paths)-1) + ")"
}

func parseExitCodeFromOutput(output string) (int, bool) {
	for _, prefix := range []string{"Process exited with code ", "Exit code: "} {
		idx := strings.Index(output, prefix)
		if idx < 0 {
			continue
		}
		rest := output[idx+len(prefix):]
		endIdx := 0
		for endIdx < len(rest) && (rest[endIdx] == '-' || (rest[endIdx] >= '0' && rest[endIdx] <= '9')) {
			endIdx++
		}
		if endIdx > 0 {
			if parsed, err := strconv.Atoi(rest[:endIdx]); err == nil {
				return parsed, true
			}
		}
	}
	return 0, false
}

func boundString(text string, maxBytes int) string {
	if maxBytes <= 0 || len(text) <= maxBytes {
		return text
	}
	cut := maxBytes
	for cut > 0 && !utf8.RuneStart(text[cut]) {
		cut--
	}
	return text[:cut] + "\n...[truncated]"
}
