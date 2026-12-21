package sessions

import (
	"bufio"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/klauspost/compress/zstd"
)

const (
	maxItemTextBytes   = 8192
	maxItemOutputBytes = 6144
	maxItemDiffBytes   = 8192
)

type TokenUsage struct {
	InputTokens       int64
	CachedInputTokens int64
	OutputTokens      int64
	ReasoningTokens   int64
	TotalTokens       int64
}

type TurnItem struct {
	ID        string
	Type      string
	Text      string
	Summary   string
	Command   string
	Output    string
	ExitCode  *int
	Status    string
	Path      string
	Diff      string
	ToolName  string
	Arguments any
	Result    any
}

type ThreadTurn struct {
	ID          string
	Index       int
	Status      string
	Model       string
	StartedAt   string
	CompletedAt string
	Items       []TurnItem
	Usage       *TokenUsage
}

type rolloutMeta struct {
	ThreadID        string
	Title           string
	Preview         string
	CWD             string
	Model           string
	ModelProvider   string
	ReasoningEffort string
	CreatedAt       string
	UpdatedAt       string
	UpdatedUnix     int64
	TokensUsed      int64
	Source          string
	ForkedFromID    string
	ActiveExternal  bool
}

type cachedRolloutMeta struct {
	modTimeNano int64
	size        int64
	meta        rolloutMeta
}

type Store struct {
	mu        sync.Mutex
	metaCache map[string]cachedRolloutMeta
}

func NewStore() *Store {
	return &Store{
		metaCache: map[string]cachedRolloutMeta{},
	}
}

func (store *Store) ReadTurns(rolloutPath string, turnOffset int, limit int) ([]ThreadTurn, int, bool, error) {
	if rolloutPath == "" {
		return []ThreadTurn{}, 0, false, nil
	}
	if limit <= 0 {
		limit = 30
	}
	if limit > 100 {
		limit = 100
	}
	if turnOffset < 0 {
		turnOffset = 0
	}
	turns, err := parseRolloutTurns(rolloutPath)
	if err != nil {
		return nil, 0, false, err
	}
	totalTurns := len(turns)
	if turnOffset >= totalTurns {
		return []ThreadTurn{}, totalTurns, false, nil
	}
	endIdx := turnOffset + limit
	hasMore := false
	if endIdx < totalTurns {
		hasMore = true
	} else {
		endIdx = totalTurns
	}
	return turns[turnOffset:endIdx], totalTurns, hasMore, nil
}

func (store *Store) inspectRolloutMeta(rolloutPath string) rolloutMeta {
	info, err := os.Stat(rolloutPath)
	if err != nil {
		return rolloutMeta{}
	}
	modNano := info.ModTime().UnixNano()
	size := info.Size()

	store.mu.Lock()
	if cached, exists := store.metaCache[rolloutPath]; exists && cached.modTimeNano == modNano && cached.size == size {
		store.mu.Unlock()
		return cached.meta
	}
	store.mu.Unlock()

	meta := scanRolloutMetadata(rolloutPath, info)
	store.mu.Lock()
	if len(store.metaCache) > 2048 {
		store.metaCache = map[string]cachedRolloutMeta{}
	}
	store.metaCache[rolloutPath] = cachedRolloutMeta{
		modTimeNano: modNano,
		size:        size,
		meta:        meta,
	}
	store.mu.Unlock()
	return meta
}

type rolloutLine struct {
	Timestamp string          `json:"timestamp"`
	Type      string          `json:"type"`
	Payload   json.RawMessage `json:"payload"`
}

func openRolloutReader(filePath string) (io.ReadCloser, error) {
	file, err := os.Open(filePath)
	if err != nil {
		return nil, err
	}
	if strings.HasSuffix(strings.ToLower(filePath), ".zst") {
		decoder, decErr := zstd.NewReader(file)
		if decErr != nil {
			_ = file.Close()
			return nil, decErr
		}
		return &zstdReadCloser{decoder: decoder, file: file}, nil
	}
	return file, nil
}

type zstdReadCloser struct {
	decoder *zstd.Decoder
	file    *os.File
}

func (reader *zstdReadCloser) Read(buf []byte) (int, error) {
	return reader.decoder.Read(buf)
}

func (reader *zstdReadCloser) Close() error {
	reader.decoder.Close()
	return reader.file.Close()
}

func scanRolloutMetadata(rolloutPath string, info os.FileInfo) rolloutMeta {
	meta := rolloutMeta{
		UpdatedAt:   info.ModTime().UTC().Format(time.RFC3339),
		UpdatedUnix: info.ModTime().Unix(),
	}
	reader, err := openRolloutReader(rolloutPath)
	if err != nil {
		return meta
	}
	defer reader.Close()

	lastTaskOpen := false
	bufReader := bufio.NewReaderSize(reader, 64<<10)
	for {
		rawLine, readErr := bufReader.ReadBytes('\n')
		if len(rawLine) > 0 {
			var line rolloutLine
			if json.Unmarshal(rawLine, &line) == nil {
				if meta.CreatedAt == "" && line.Timestamp != "" {
					meta.CreatedAt = line.Timestamp
				}
				switch line.Type {
				case "session_meta":
					var sessionPayload struct {
						ID            string `json:"id"`
						CWD           string `json:"cwd"`
						Model         string `json:"model"`
						ModelProvider string `json:"model_provider"`
						ForkedFromID  string `json:"forked_from_id"`
						Source        any    `json:"source"`
						Timestamp     string `json:"timestamp"`
					}
					if json.Unmarshal(line.Payload, &sessionPayload) == nil {
						if sessionPayload.ID != "" {
							meta.ThreadID = sessionPayload.ID
						}
						if sessionPayload.CWD != "" {
							meta.CWD = sessionPayload.CWD
						}
						if sessionPayload.Model != "" {
							meta.Model = sessionPayload.Model
						}
						if sessionPayload.ModelProvider != "" {
							meta.ModelProvider = sessionPayload.ModelProvider
						}
						if sessionPayload.ForkedFromID != "" {
							meta.ForkedFromID = sessionPayload.ForkedFromID
						}
						if sessionPayload.Timestamp != "" && meta.CreatedAt == "" {
							meta.CreatedAt = sessionPayload.Timestamp
						}
						if sourceStr, ok := sessionPayload.Source.(string); ok {
							meta.Source = sourceStr
						} else if sourceBytes, marshalErr := json.Marshal(sessionPayload.Source); marshalErr == nil {
							meta.Source = summarizeThreadSource(string(sourceBytes))
						}
					}
				case "turn_context":
					var turnCtx struct {
						Model  string `json:"model"`
						CWD    string `json:"cwd"`
						Effort string `json:"effort"`
					}
					if json.Unmarshal(line.Payload, &turnCtx) == nil {
						if turnCtx.Model != "" {
							meta.Model = turnCtx.Model
						}
						if turnCtx.CWD != "" && meta.CWD == "" {
							meta.CWD = turnCtx.CWD
						}
						if turnCtx.Effort != "" {
							meta.ReasoningEffort = turnCtx.Effort
						}
					}
				case "event_msg":
					var eventPayload struct {
						Type    string `json:"type"`
						Message string `json:"message"`
						Info    *struct {
							TotalTokenUsage *struct {
								TotalTokens int64 `json:"total_tokens"`
							} `json:"total_token_usage"`
						} `json:"info"`
					}
					if json.Unmarshal(line.Payload, &eventPayload) == nil {
						switch eventPayload.Type {
						case "task_started", "turn_started":
							lastTaskOpen = true
						case "task_complete", "turn_complete", "turn_aborted":
							lastTaskOpen = false
						case "user_message":
							if meta.Preview == "" && strings.TrimSpace(eventPayload.Message) != "" {
								meta.Preview = truncatePreview(eventPayload.Message, 240)
								meta.Title = truncatePreview(eventPayload.Message, 80)
							}
						case "token_count":
							if eventPayload.Info != nil && eventPayload.Info.TotalTokenUsage != nil {
								if eventPayload.Info.TotalTokenUsage.TotalTokens > meta.TokensUsed {
									meta.TokensUsed = eventPayload.Info.TotalTokenUsage.TotalTokens
								}
							}
						}
					}
				case "response_item":
					if meta.Preview == "" {
						if text := extractUserMessageFromResponseItem(line.Payload); text != "" {
							meta.Preview = truncatePreview(text, 240)
							meta.Title = truncatePreview(text, 80)
						}
					}
				}
			}
		}
		if readErr != nil {
			break
		}
	}
	if lastTaskOpen && time.Since(info.ModTime()) <= 20*time.Minute {
		meta.ActiveExternal = true
	}
	return meta
}

func parseRolloutTurns(rolloutPath string) ([]ThreadTurn, error) {
	reader, err := openRolloutReader(rolloutPath)
	if err != nil {
		return nil, err
	}
	defer reader.Close()

	turns := make([]ThreadTurn, 0, 8)
	var currentTurn *ThreadTurn
	callIndex := map[string]struct {
		turnIdx int
		itemIdx int
	}{}
	seenCheckpoints := map[string]struct{}{}
	itemCounter := 0
	currentModel := ""

	ensureTurn := func(timestamp string, explicitID string) *ThreadTurn {
		if currentTurn != nil {
			return currentTurn
		}
		turnID := explicitID
		if turnID == "" {
			turnID = "turn-" + strconv.Itoa(len(turns)+1)
		}
		turns = append(turns, ThreadTurn{
			ID:        turnID,
			Index:     len(turns),
			Status:    "completed",
			Model:     currentModel,
			StartedAt: timestamp,
			Items:     []TurnItem{},
		})
		currentTurn = &turns[len(turns)-1]
		return currentTurn
	}

	nextItemID := func(prefix string) string {
		itemCounter++
		return prefix + "-" + strconv.Itoa(itemCounter)
	}

	appendUniqueItem := func(turn *ThreadTurn, item TurnItem, dedupKey string) int {
		if dedupKey != "" {
			if _, exists := seenCheckpoints[dedupKey]; exists {
				return -1
			}
			seenCheckpoints[dedupKey] = struct{}{}
		}
		if len(turn.Items) > 0 {
			prev := turn.Items[len(turn.Items)-1]
			if prev.Type == item.Type && prev.Text != "" && prev.Text == item.Text && prev.Summary == item.Summary {
				return len(turn.Items) - 1
			}
		}
		turn.Items = append(turn.Items, item)
		return len(turn.Items) - 1
	}

	bufReader := bufio.NewReaderSize(reader, 64<<10)
	for {
		rawLine, readErr := bufReader.ReadBytes('\n')
		if len(rawLine) > 0 {
			var line rolloutLine
			if json.Unmarshal(rawLine, &line) == nil {
				switch line.Type {
				case "turn_context":
					var ctxPayload struct {
						Model  string `json:"model"`
						TurnID string `json:"turn_id"`
					}
					if json.Unmarshal(line.Payload, &ctxPayload) == nil {
						if ctxPayload.Model != "" {
							currentModel = ctxPayload.Model
							if currentTurn != nil && currentTurn.Model == "" {
								currentTurn.Model = currentModel
							}
						}
					}
				case "event_msg":
					var eventPayload struct {
						Type    string `json:"type"`
						TurnID  string `json:"turn_id"`
						Message string `json:"message"`
						Text    string `json:"text"`
						Reason  string `json:"reason"`
						Info    *struct {
							LastTokenUsage *struct {
								InputTokens           int64 `json:"input_tokens"`
								CachedInputTokens     int64 `json:"cached_input_tokens"`
								OutputTokens          int64 `json:"output_tokens"`
								ReasoningOutputTokens int64 `json:"reasoning_output_tokens"`
								TotalTokens           int64 `json:"total_tokens"`
							} `json:"last_token_usage"`
						} `json:"info"`
					}
					if json.Unmarshal(line.Payload, &eventPayload) == nil {
						switch eventPayload.Type {
						case "task_started", "turn_started":
							if currentTurn != nil && len(currentTurn.Items) > 0 {
								currentTurn = nil
							}
							turn := ensureTurn(line.Timestamp, eventPayload.TurnID)
							turn.Status = "running"
						case "task_complete", "turn_complete":
							if currentTurn != nil {
								currentTurn.Status = "completed"
								currentTurn.CompletedAt = line.Timestamp
								currentTurn = nil
							}
						case "turn_aborted":
							if currentTurn != nil {
								currentTurn.Status = "interrupted"
								currentTurn.CompletedAt = line.Timestamp
								currentTurn = nil
							}
						case "user_message":
							if strings.TrimSpace(eventPayload.Message) != "" {
								turn := ensureTurn(line.Timestamp, "")
								appendUniqueItem(turn, TurnItem{
									ID:   nextItemID("user"),
									Type: "user_message",
									Text: boundString(eventPayload.Message, maxItemTextBytes),
								}, "")
							}
						case "agent_message":
							if strings.TrimSpace(eventPayload.Message) != "" {
								turn := ensureTurn(line.Timestamp, "")
								appendUniqueItem(turn, TurnItem{
									ID:   nextItemID("agent"),
									Type: "agent_message",
									Text: boundString(eventPayload.Message, maxItemTextBytes),
								}, "")
							}
						case "agent_reasoning":
							if strings.TrimSpace(eventPayload.Text) != "" {
								turn := ensureTurn(line.Timestamp, "")
								appendUniqueItem(turn, TurnItem{
									ID:      nextItemID("reason"),
									Type:    "reasoning",
									Summary: boundString(eventPayload.Text, maxItemTextBytes),
								}, "")
							}
						case "token_count":
							if currentTurn != nil && eventPayload.Info != nil && eventPayload.Info.LastTokenUsage != nil {
								last := eventPayload.Info.LastTokenUsage
								currentTurn.Usage = &TokenUsage{
									InputTokens:       last.InputTokens,
									CachedInputTokens: last.CachedInputTokens,
									OutputTokens:      last.OutputTokens,
									ReasoningTokens:   last.ReasoningOutputTokens,
									TotalTokens:       last.TotalTokens,
								}
							}
						case "error":
							msg := firstNonBlank(eventPayload.Message, eventPayload.Reason, eventPayload.Text)
							if msg != "" {
								turn := ensureTurn(line.Timestamp, "")
								appendUniqueItem(turn, TurnItem{
									ID:   nextItemID("err"),
									Type: "error",
									Text: boundString(msg, maxItemTextBytes),
								}, "")
							}
						}
					}
				case "response_item":
					var respPayload struct {
						Type      string          `json:"type"`
						ID        string          `json:"id"`
						Role      string          `json:"role"`
						Name      string          `json:"name"`
						CallID    string          `json:"call_id"`
						Arguments string          `json:"arguments"`
						Input     string          `json:"input"`
						Output    string          `json:"output"`
						Content   json.RawMessage `json:"content"`
						Summary   json.RawMessage `json:"summary"`
					}
					if json.Unmarshal(line.Payload, &respPayload) == nil {
						switch respPayload.Type {
						case "message":
							if respPayload.Role == "user" {
								text := extractMessageContentText(respPayload.Content)
								if text != "" && !isBoilerplateUserContext(text) {
									if currentTurn != nil && hasAssistantOutput(currentTurn) {
										currentTurn.Status = "completed"
										currentTurn = nil
									}
									turn := ensureTurn(line.Timestamp, "")
									dedupKey := ""
									if respPayload.ID != "" {
										dedupKey = "msg:" + respPayload.ID
									}
									appendUniqueItem(turn, TurnItem{
										ID:   firstNonBlank(respPayload.ID, nextItemID("user")),
										Type: "user_message",
										Text: boundString(text, maxItemTextBytes),
									}, dedupKey)
								}
							} else if respPayload.Role == "assistant" {
								text := extractMessageContentText(respPayload.Content)
								if text != "" {
									turn := ensureTurn(line.Timestamp, "")
									dedupKey := ""
									if respPayload.ID != "" {
										dedupKey = "msg:" + respPayload.ID
									}
									appendUniqueItem(turn, TurnItem{
										ID:   firstNonBlank(respPayload.ID, nextItemID("agent")),
										Type: "agent_message",
										Text: boundString(text, maxItemTextBytes),
									}, dedupKey)
								}
							}
						case "reasoning":
							summary := extractReasoningSummary(respPayload.Summary, respPayload.Content)
							if summary != "" {
								turn := ensureTurn(line.Timestamp, "")
								dedupKey := ""
								if respPayload.ID != "" {
									dedupKey = "reason:" + respPayload.ID
								}
								appendUniqueItem(turn, TurnItem{
									ID:      firstNonBlank(respPayload.ID, nextItemID("reason")),
									Type:    "reasoning",
									Summary: boundString(summary, maxItemTextBytes),
								}, dedupKey)
							}
						case "function_call":
							turn := ensureTurn(line.Timestamp, "")
							item := buildFunctionCallItem(respPayload.Name, respPayload.Arguments, firstNonBlank(respPayload.CallID, nextItemID("tool")))
							dedupKey := ""
							if respPayload.CallID != "" {
								dedupKey = "call:" + respPayload.CallID
							}
							itemIdx := appendUniqueItem(turn, item, dedupKey)
							if respPayload.CallID != "" && itemIdx >= 0 {
								callIndex[respPayload.CallID] = struct {
									turnIdx int
									itemIdx int
								}{turnIdx: len(turns) - 1, itemIdx: itemIdx}
							}
						case "custom_tool_call":
							turn := ensureTurn(line.Timestamp, "")
							item := buildCustomToolItem(respPayload.Name, respPayload.Input, firstNonBlank(respPayload.CallID, nextItemID("custom")))
							dedupKey := ""
							if respPayload.CallID != "" {
								dedupKey = "call:" + respPayload.CallID
							}
							itemIdx := appendUniqueItem(turn, item, dedupKey)
							if respPayload.CallID != "" && itemIdx >= 0 {
								callIndex[respPayload.CallID] = struct {
									turnIdx int
									itemIdx int
								}{turnIdx: len(turns) - 1, itemIdx: itemIdx}
							}
						case "function_call_output", "custom_tool_call_output":
							if target, exists := callIndex[respPayload.CallID]; exists {
								targetItem := &turns[target.turnIdx].Items[target.itemIdx]
								boundedOut := boundString(respPayload.Output, maxItemOutputBytes)
								if targetItem.Type == "command" {
									targetItem.Output = boundedOut
									if exitCode, ok := parseExitCodeFromOutput(respPayload.Output); ok {
										targetItem.ExitCode = &exitCode
									}
									targetItem.Status = "completed"
								} else {
									targetItem.Result = boundedOut
									targetItem.Status = "completed"
								}
							}
						}
					}
				}
			}
		}
		if readErr != nil {
			break
		}
	}
	for idx := range turns {
		if turns[idx].Status == "running" && idx < len(turns)-1 {
			turns[idx].Status = "completed"
		}
	}
	return turns, nil
}

func discoverRolloutFiles(homeDir string) []string {
	byStem := map[string]string{}
	for _, subDir := range []string{"sessions", "archived_sessions"} {
		root := filepath.Join(homeDir, subDir)
		_ = filepath.WalkDir(root, func(filePath string, entry os.DirEntry, err error) error {
			if err != nil || entry.IsDir() {
				return nil
			}
			lower := strings.ToLower(entry.Name())
			if !strings.HasSuffix(lower, ".jsonl") && !strings.HasSuffix(lower, ".jsonl.zst") {
				return nil
			}
			stem := strings.TrimSuffix(strings.TrimSuffix(lower, ".zst"), ".jsonl")
			existing, exists := byStem[stem]
			if !exists {
				byStem[stem] = filePath
				return nil
			}
			if strings.HasSuffix(strings.ToLower(existing), ".zst") && strings.HasSuffix(lower, ".jsonl") {
				byStem[stem] = filePath
			}
			return nil
		})
	}
	files := make([]string, 0, len(byStem))
	for _, filePath := range byStem {
		files = append(files, filePath)
	}
	return files
}

func resolveRolloutPath(homeDir string, recordedPath string, threadID string) string {
	if recordedPath != "" {
		if _, err := os.Stat(recordedPath); err == nil {
			return recordedPath
		}
		if strings.HasSuffix(recordedPath, ".jsonl") {
			if _, err := os.Stat(recordedPath + ".zst"); err == nil {
				return recordedPath + ".zst"
			}
		}
	}
	if threadID == "" {
		return ""
	}
	return findRolloutFileByThreadID(homeDir, threadID)
}

func findRolloutFileByThreadID(homeDir string, threadID string) string {
	for _, filePath := range discoverRolloutFiles(homeDir) {
		if strings.Contains(filepath.Base(filePath), threadID) {
			return filePath
		}
	}
	return ""
}

func extractThreadIDFromFilename(filePath string) string {
	base := filepath.Base(filePath)
	base = strings.TrimSuffix(strings.TrimSuffix(base, ".zst"), ".jsonl")
	if len(base) >= 36 {
		candidate := base[len(base)-36:]
		if strings.Count(candidate, "-") == 4 {
			return candidate
		}
	}
	return base
}

func extractUserMessageFromResponseItem(payload json.RawMessage) string {
	var item struct {
		Type    string          `json:"type"`
		Role    string          `json:"role"`
		Content json.RawMessage `json:"content"`
	}
	if json.Unmarshal(payload, &item) != nil || item.Type != "message" || item.Role != "user" {
		return ""
	}
	text := extractMessageContentText(item.Content)
	if isBoilerplateUserContext(text) {
		return ""
	}
	return text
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
	return strings.HasPrefix(trimmed, "# AGENTS.md instructions") ||
		strings.HasPrefix(trimmed, "<environment_context>") ||
		strings.HasPrefix(trimmed, "<INSTRUCTIONS>")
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
	if len(text) <= maxBytes {
		return text
	}
	truncated := text[:maxBytes]
	return truncated + "\n...[truncated]"
}
