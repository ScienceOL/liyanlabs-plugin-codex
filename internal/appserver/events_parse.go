package appserver

import (
	"strings"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/sessions"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/usage"
)

func convertNotificationItem(raw any) *sessions.TurnItem {
	itemMap, ok := raw.(map[string]any)
	if !ok {
		return nil
	}
	rawType := stringField(itemMap, "type")
	item := &sessions.TurnItem{
		ID:     stringField(itemMap, "id"),
		Status: stringField(itemMap, "status"),
	}
	switch rawType {
	case "userMessage", "user_message":
		item.Type = "user_message"
		item.Text = extractContentText(itemMap)
	case "agentMessage", "agent_message":
		item.Type = "agent_message"
		item.Text = firstRawString(rawStringField(itemMap, "text"), extractContentText(itemMap))
	case "reasoning":
		item.Type = "reasoning"
		item.Summary = firstString(joinStringSlice(itemMap["summary"]), joinStringSlice(itemMap["content"]), stringField(itemMap, "text"))
	case "commandExecution", "command_execution":
		item.Type = "command"
		item.Command = stringField(itemMap, "command")
		item.Output = rawStringField(itemMap, "aggregatedOutput")
		if exitVal, ok := intField(itemMap, "exitCode"); ok {
			item.ExitCode = &exitVal
		}
	case "fileChange", "file_change":
		item.Type = "file_change"
		item.Diff = rawStringField(itemMap, "diff")
		item.Path = stringField(itemMap, "path")
		if changes, ok := itemMap["changes"].([]any); ok && len(changes) > 0 {
			if firstChange, ok := changes[0].(map[string]any); ok {
				if item.Path == "" {
					item.Path = stringField(firstChange, "path")
				}
				if item.Diff == "" {
					item.Diff = rawStringField(firstChange, "diff")
				}
			}
		}
	case "plan":
		item.Type = "plan"
		item.Text = rawStringField(itemMap, "text")
	case "mcpToolCall", "dynamicToolCall", "tool_call":
		item.Type = "tool_call"
		item.ToolName = firstString(stringField(itemMap, "tool"), stringField(itemMap, "name"))
		item.Arguments = itemMap["arguments"]
		item.Result = itemMap["result"]
	default:
		return nil
	}
	return item
}

func parseApprovalQuestions(raw any) []ApprovalQuestion {
	list, ok := raw.([]any)
	if !ok {
		return nil
	}
	questions := make([]ApprovalQuestion, 0, len(list))
	for _, rawEntry := range list {
		row, ok := rawEntry.(map[string]any)
		if !ok {
			continue
		}
		question := ApprovalQuestion{
			ID:       stringField(row, "id"),
			Header:   stringField(row, "header"),
			Question: stringField(row, "question"),
		}
		if rawOpts, ok := row["options"].([]any); ok {
			for _, rawOpt := range rawOpts {
				optMap, ok := rawOpt.(map[string]any)
				if !ok {
					continue
				}
				label := stringField(optMap, "label")
				if label != "" {
					question.Options = append(question.Options, ApprovalOption{
						Label:       label,
						Description: stringField(optMap, "description"),
					})
				}
			}
		}
		if question.ID != "" || question.Question != "" {
			questions = append(questions, question)
		}
	}
	return questions
}

func parseNotificationTokenUsage(envelope map[string]any) *sessions.TokenUsage {
	usageMap, ok := envelope["tokenUsage"].(map[string]any)
	if !ok {
		return nil
	}
	lastMap, ok := usageMap["last"].(map[string]any)
	if !ok {
		lastMap, ok = usageMap["total"].(map[string]any)
		if !ok {
			return nil
		}
	}
	return &sessions.TokenUsage{
		InputTokens:       int64Field(lastMap, "inputTokens"),
		CachedInputTokens: int64Field(lastMap, "cachedInputTokens"),
		OutputTokens:      int64Field(lastMap, "outputTokens"),
		ReasoningTokens:   int64Field(lastMap, "reasoningOutputTokens"),
		TotalTokens:       int64Field(lastMap, "totalTokens"),
	}
}

func parseNotificationRateLimits(envelope map[string]any) *usage.RateLimits {
	rlMap, ok := envelope["rateLimits"].(map[string]any)
	if !ok {
		return nil
	}
	return &usage.RateLimits{
		Primary:   parseNotificationRateWindow(rlMap["primary"]),
		Secondary: parseNotificationRateWindow(rlMap["secondary"]),
		LimitName: stringField(rlMap, "limitName"),
		PlanType:  stringField(rlMap, "planType"),
	}
}

func parseNotificationRateWindow(raw any) *usage.RateWindow {
	winMap, ok := raw.(map[string]any)
	if !ok {
		return nil
	}
	usedPct := floatField(winMap, "usedPercent")
	windowMins := int(int64Field(winMap, "windowDurationMins"))
	resetsAtUnix := int64Field(winMap, "resetsAt")
	resetsAt := ""
	if resetsAtUnix > 0 {
		resetsAt = time.Unix(resetsAtUnix, 0).UTC().Format(time.RFC3339)
	}
	return &usage.RateWindow{
		UsedPercent:   usedPct,
		WindowMinutes: windowMins,
		ResetsAt:      resetsAt,
	}
}

func extractTurnID(envelope map[string]any) string {
	if turnID := stringField(envelope, "turnId"); turnID != "" {
		return turnID
	}
	if turnMap, ok := envelope["turn"].(map[string]any); ok {
		return stringField(turnMap, "id")
	}
	return ""
}

func extractTurnStatus(envelope map[string]any) string {
	if turnMap, ok := envelope["turn"].(map[string]any); ok {
		return strings.ToLower(stringField(turnMap, "status"))
	}
	return strings.ToLower(stringField(envelope, "status"))
}

func extractTurnError(envelope map[string]any) string {
	if errMap, ok := envelope["error"].(map[string]any); ok {
		return stringField(errMap, "message")
	}
	if turnMap, ok := envelope["turn"].(map[string]any); ok {
		if errMap, ok := turnMap["error"].(map[string]any); ok {
			return stringField(errMap, "message")
		}
	}
	return ""
}

func extractContentText(itemMap map[string]any) string {
	contentList, ok := itemMap["content"].([]any)
	if !ok {
		return rawStringField(itemMap, "text")
	}
	parts := make([]string, 0, len(contentList))
	for _, rawPart := range contentList {
		if strPart, ok := rawPart.(string); ok && strPart != "" {
			parts = append(parts, strPart)
			continue
		}
		if partMap, ok := rawPart.(map[string]any); ok {
			if text := rawStringField(partMap, "text"); text != "" {
				parts = append(parts, text)
			}
		}
	}
	return strings.Join(parts, "\n")
}

func joinStringSlice(raw any) string {
	list, ok := raw.([]any)
	if !ok {
		return ""
	}
	parts := make([]string, 0, len(list))
	for _, item := range list {
		if text, ok := item.(string); ok && strings.TrimSpace(text) != "" {
			parts = append(parts, text)
		}
	}
	return strings.Join(parts, "\n")
}

func stringField(data map[string]any, key string) string {
	if data == nil {
		return ""
	}
	val, _ := data[key].(string)
	return strings.TrimSpace(val)
}

func rawStringField(data map[string]any, key string) string {
	if data == nil {
		return ""
	}
	val, _ := data[key].(string)
	return val
}

func intField(data map[string]any, key string) (int, bool) {
	if data == nil {
		return 0, false
	}
	if num, ok := data[key].(float64); ok {
		return int(num), true
	}
	return 0, false
}

func int64Field(data map[string]any, key string) int64 {
	if data == nil {
		return 0
	}
	if num, ok := data[key].(float64); ok {
		return int64(num)
	}
	return 0
}

func floatField(data map[string]any, key string) float64 {
	if data == nil {
		return 0
	}
	if num, ok := data[key].(float64); ok {
		return num
	}
	return 0
}

func firstString(values ...string) string {
	for _, val := range values {
		if trimmed := strings.TrimSpace(val); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

func firstRawString(values ...string) string {
	for _, val := range values {
		if val != "" {
			return val
		}
	}
	return ""
}
