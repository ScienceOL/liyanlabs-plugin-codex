package appserver

import (
	"encoding/json"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/sessions"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/usage"
)

const maxBufferedEvents = 512

type ApprovalOption struct {
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
}

type ApprovalQuestion struct {
	ID       string           `json:"id"`
	Header   string           `json:"header,omitempty"`
	Question string           `json:"question"`
	Options  []ApprovalOption `json:"options,omitempty"`
}

type PendingApproval struct {
	ApprovalID           string             `json:"approvalId"`
	ThreadID             string             `json:"threadId"`
	TurnID               string             `json:"turnId,omitempty"`
	Kind                 string             `json:"kind"`
	Title                string             `json:"title"`
	Summary              string             `json:"summary"`
	Command              string             `json:"command,omitempty"`
	CWD                  string             `json:"cwd,omitempty"`
	Paths                []string           `json:"paths,omitempty"`
	Diff                 string             `json:"diff,omitempty"`
	Questions            []ApprovalQuestion `json:"questions,omitempty"`
	CreatedAt            string             `json:"createdAt"`
	RequestID            json.RawMessage    `json:"-"`
	RequestedPermissions json.RawMessage    `json:"-"`
}

type PollEvent struct {
	Cursor     int64                `json:"cursor"`
	Type       string               `json:"type"`
	ItemID     string               `json:"itemId,omitempty"`
	Text       string               `json:"text,omitempty"`
	Item       *sessions.TurnItem   `json:"item,omitempty"`
	Usage      *sessions.TokenUsage `json:"usage,omitempty"`
	RateLimits *usage.RateLimits    `json:"rateLimits,omitempty"`
	Approval   *PendingApproval     `json:"approval,omitempty"`
	Error      string               `json:"error,omitempty"`
	Timestamp  string               `json:"timestamp,omitempty"`
}

type ThreadStreamState struct {
	ThreadID         string
	TurnID           string
	State            string
	StartedAt        string
	LastCursor       int64
	LastAnswer       string
	LastError        string
	TokensUsed       int64
	Events           []PollEvent
	PendingApprovals map[string]PendingApproval
}

type PollSnapshot struct {
	ThreadID         string
	TurnID           string
	State            string
	Cursor           int64
	Events           []PollEvent
	PendingApprovals []PendingApproval
	Truncated        bool
	LastAnswer       string
	LastError        string
	TokensUsed       int64
	StartedAt        string
}

type EventHub struct {
	mu      sync.Mutex
	threads map[string]*ThreadStreamState
}

func NewEventHub() *EventHub {
	return &EventHub{
		threads: map[string]*ThreadStreamState{},
	}
}

func (hub *EventHub) MarkTurnStarted(threadID string, turnID string) int64 {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state := hub.ensureThreadLocked(threadID)
	if state.TurnID == turnID && isTerminalTurnState(state.State) {
		return state.LastCursor
	}
	if state.TurnID != turnID {
		state.LastAnswer = ""
		state.LastError = ""
	}
	state.TurnID = turnID
	state.State = "running"
	state.StartedAt = time.Now().UTC().Format(time.RFC3339)
	return state.LastCursor
}

func (hub *EventHub) CurrentCursor(threadID string) int64 {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state, exists := hub.threads[threadID]
	if !exists {
		return 0
	}
	return state.LastCursor
}

func isTerminalTurnState(turnState string) bool {
	return turnState == "completed" || turnState == "failed" || turnState == "interrupted"
}

func (hub *EventHub) MarkTurnInterrupted(threadID string) {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state := hub.ensureThreadLocked(threadID)
	if state.State == "running" {
		state.State = "interrupted"
	}
}

func (hub *EventHub) HasActiveWork() bool {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	for _, state := range hub.threads {
		if state.State == "running" || len(state.PendingApprovals) > 0 {
			return true
		}
	}
	return false
}

func (hub *EventHub) Poll(threadID string, afterCursor int64) PollSnapshot {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state, exists := hub.threads[threadID]
	if !exists {
		return PollSnapshot{
			ThreadID:         threadID,
			State:            "idle",
			Cursor:           afterCursor,
			Events:           []PollEvent{},
			PendingApprovals: []PendingApproval{},
		}
	}
	truncated := false
	filtered := make([]PollEvent, 0, len(state.Events))
	if len(state.Events) > 0 && afterCursor > 0 && state.Events[0].Cursor > afterCursor+1 {
		truncated = true
	}
	for _, ev := range state.Events {
		if ev.Cursor > afterCursor {
			filtered = append(filtered, ev)
		}
	}
	approvals := make([]PendingApproval, 0, len(state.PendingApprovals))
	for _, approval := range state.PendingApprovals {
		approvals = append(approvals, approval)
	}
	return PollSnapshot{
		ThreadID:         threadID,
		TurnID:           state.TurnID,
		State:            state.State,
		Cursor:           state.LastCursor,
		Events:           filtered,
		PendingApprovals: approvals,
		Truncated:        truncated,
		LastAnswer:       state.LastAnswer,
		LastError:        state.LastError,
		TokensUsed:       state.TokensUsed,
		StartedAt:        state.StartedAt,
	}
}

func (hub *EventHub) RegisterApproval(requestID json.RawMessage, method string, params json.RawMessage) {
	approval := parseApprovalRequest(requestID, method, params)
	if approval.ThreadID == "" {
		return
	}
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state := hub.ensureThreadLocked(approval.ThreadID)
	state.PendingApprovals[approval.ApprovalID] = approval
	approvalCopy := approval
	hub.appendEventLocked(state, PollEvent{
		Type:      "approval_requested",
		ItemID:    approval.ApprovalID,
		Approval:  &approvalCopy,
		Timestamp: approval.CreatedAt,
	})
}

func (hub *EventHub) TakePendingApproval(threadID string, approvalID string) (PendingApproval, bool) {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	if threadID != "" {
		if state, exists := hub.threads[threadID]; exists {
			if approval, ok := state.PendingApprovals[approvalID]; ok {
				delete(state.PendingApprovals, approvalID)
				return approval, true
			}
		}
	}
	for _, state := range hub.threads {
		if approval, ok := state.PendingApprovals[approvalID]; ok {
			delete(state.PendingApprovals, approvalID)
			return approval, true
		}
	}
	return PendingApproval{}, false
}

func (hub *EventHub) RecordApprovalResolved(threadID string, approvalID string) {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state := hub.ensureThreadLocked(threadID)
	hub.appendEventLocked(state, PollEvent{
		Type:      "approval_resolved",
		ItemID:    approvalID,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	})
}

func (hub *EventHub) DrainAllPendingApprovals() []PendingApproval {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	drained := []PendingApproval{}
	for _, state := range hub.threads {
		for approvalID, approval := range state.PendingApprovals {
			drained = append(drained, approval)
			delete(state.PendingApprovals, approvalID)
		}
	}
	return drained
}

func (hub *EventHub) HandleNotification(method string, params json.RawMessage) {
	var envelope map[string]any
	if err := json.Unmarshal(params, &envelope); err != nil {
		return
	}
	threadID := stringField(envelope, "threadId")
	nowISO := time.Now().UTC().Format(time.RFC3339)

	hub.mu.Lock()
	defer hub.mu.Unlock()

	if method == "account/rateLimits/updated" {
		limits := parseNotificationRateLimits(envelope)
		if limits == nil {
			return
		}
		for _, state := range hub.threads {
			if state.State == "running" {
				hub.appendEventLocked(state, PollEvent{
					Type:       "rate_limits",
					RateLimits: limits,
					Timestamp:  nowISO,
				})
			}
		}
		return
	}
	if threadID == "" {
		return
	}
	state := hub.ensureThreadLocked(threadID)
	switch method {
	case "turn/started":
		turnID := extractTurnID(envelope)
		if turnID != "" && state.TurnID != turnID {
			state.LastAnswer = ""
			state.LastError = ""
			state.TurnID = turnID
		}
		state.State = "running"
		state.StartedAt = nowISO
	case "turn/completed":
		if turnID := extractTurnID(envelope); turnID != "" {
			state.TurnID = turnID
		}
		turnStatus := extractTurnStatus(envelope)
		switch turnStatus {
		case "failed":
			state.State = "failed"
		case "interrupted":
			state.State = "interrupted"
		default:
			state.State = "completed"
		}
		if errMsg := extractTurnError(envelope); errMsg != "" {
			state.LastError = errMsg
		}
		hub.appendEventLocked(state, PollEvent{
			Type:      "turn_completed",
			Timestamp: nowISO,
		})
	case "item/agentMessage/delta":
		delta := rawStringField(envelope, "delta")
		itemID := stringField(envelope, "itemId")
		if delta != "" {
			state.LastAnswer += delta
			hub.appendCoalescedDeltaLocked(state, "agent_delta", itemID, delta, nowISO)
		}
	case "item/reasoning/summaryTextDelta", "item/reasoning/textDelta":
		delta := rawStringField(envelope, "delta")
		itemID := stringField(envelope, "itemId")
		if delta != "" {
			hub.appendCoalescedDeltaLocked(state, "reasoning_delta", itemID, delta, nowISO)
		}
	case "item/commandExecution/outputDelta":
		delta := rawStringField(envelope, "delta")
		itemID := stringField(envelope, "itemId")
		if delta != "" {
			hub.appendCoalescedDeltaLocked(state, "command_delta", itemID, delta, nowISO)
		}
	case "item/plan/delta":
		delta := rawStringField(envelope, "delta")
		itemID := stringField(envelope, "itemId")
		if delta != "" {
			hub.appendCoalescedDeltaLocked(state, "plan_delta", itemID, delta, nowISO)
		}
	case "item/fileChange/outputDelta":
		delta := rawStringField(envelope, "delta")
		itemID := stringField(envelope, "itemId")
		if delta != "" {
			hub.appendEventLocked(state, PollEvent{
				Type:      "file_change",
				ItemID:    itemID,
				Text:      delta,
				Timestamp: nowISO,
			})
		}
	case "item/started":
		if item := convertNotificationItem(envelope["item"]); item != nil {
			hub.appendEventLocked(state, PollEvent{
				Type:      "item_started",
				ItemID:    item.ID,
				Item:      item,
				Timestamp: nowISO,
			})
		}
	case "item/completed":
		if item := convertNotificationItem(envelope["item"]); item != nil {
			if item.Type == "agent_message" && item.Text != "" {
				state.LastAnswer = item.Text
			}
			hub.appendEventLocked(state, PollEvent{
				Type:      "item_completed",
				ItemID:    item.ID,
				Item:      item,
				Timestamp: nowISO,
			})
		}
	case "thread/tokenUsage/updated":
		if tokenUsage := parseNotificationTokenUsage(envelope); tokenUsage != nil {
			if tokenUsage.TotalTokens > state.TokensUsed {
				state.TokensUsed = tokenUsage.TotalTokens
			}
			hub.appendEventLocked(state, PollEvent{
				Type:      "token_usage",
				Usage:     tokenUsage,
				Timestamp: nowISO,
			})
		}
	case "error":
		errMsg := extractTurnError(envelope)
		if errMsg == "" {
			errMsg = stringField(envelope, "message")
		}
		if errMsg != "" {
			state.LastError = errMsg
			hub.appendEventLocked(state, PollEvent{
				Type:      "error",
				Error:     errMsg,
				Timestamp: nowISO,
			})
		}
	}
}

func (hub *EventHub) ensureThreadLocked(threadID string) *ThreadStreamState {
	state, exists := hub.threads[threadID]
	if !exists {
		state = &ThreadStreamState{
			ThreadID:         threadID,
			State:            "idle",
			Events:           make([]PollEvent, 0, 32),
			PendingApprovals: map[string]PendingApproval{},
		}
		hub.threads[threadID] = state
	}
	return state
}

func (hub *EventHub) appendCoalescedDeltaLocked(
	state *ThreadStreamState,
	eventType string,
	itemID string,
	delta string,
	timestamp string,
) {
	if len(state.Events) >= maxBufferedEvents/2 {
		lastIdx := len(state.Events) - 1
		last := &state.Events[lastIdx]
		if last.Type == eventType && last.ItemID == itemID && len(last.Text)+len(delta) <= 4096 {
			state.LastCursor++
			last.Cursor = state.LastCursor
			last.Text += delta
			last.Timestamp = timestamp
			return
		}
	}
	hub.appendEventLocked(state, PollEvent{
		Type:      eventType,
		ItemID:    itemID,
		Text:      delta,
		Timestamp: timestamp,
	})
}

func (hub *EventHub) appendEventLocked(state *ThreadStreamState, ev PollEvent) {
	state.LastCursor++
	ev.Cursor = state.LastCursor
	state.Events = append(state.Events, ev)
	if len(state.Events) > maxBufferedEvents {
		overflow := len(state.Events) - maxBufferedEvents
		state.Events = append([]PollEvent(nil), state.Events[overflow:]...)
	}
}

func parseApprovalRequest(requestID json.RawMessage, method string, params json.RawMessage) PendingApproval {
	var envelope map[string]any
	_ = json.Unmarshal(params, &envelope)
	approvalID := uuid.NewString()
	approval := PendingApproval{
		ApprovalID: approvalID,
		ThreadID:   stringField(envelope, "threadId"),
		TurnID:     stringField(envelope, "turnId"),
		CreatedAt:  time.Now().UTC().Format(time.RFC3339),
		RequestID:  append(json.RawMessage(nil), requestID...),
	}
	switch method {
	case "item/commandExecution/requestApproval":
		approval.Kind = "command"
		approval.Title = "Command Approval Required"
		approval.Command = stringField(envelope, "command")
		approval.CWD = stringField(envelope, "cwd")
		approval.Summary = firstString(stringField(envelope, "reason"), approval.Command, "Codex wants to run a shell command.")
	case "item/fileChange/requestApproval":
		approval.Kind = "file_change"
		approval.Title = "File Change Approval Required"
		approval.Summary = firstString(stringField(envelope, "reason"), "Codex wants to modify files in the workspace.")
		approval.Diff = rawStringField(envelope, "diff")
		if rawPaths, ok := envelope["paths"].([]any); ok {
			for _, rawPath := range rawPaths {
				if pathStr, ok := rawPath.(string); ok && pathStr != "" {
					approval.Paths = append(approval.Paths, pathStr)
				}
			}
		}
	case "item/permissions/requestApproval":
		approval.Kind = "permissions"
		approval.Title = "Additional Permissions Requested"
		approval.Summary = firstString(stringField(envelope, "reason"), "Codex requests elevated execution permissions.")
		if permRaw, exists := envelope["permissions"]; exists {
			approval.RequestedPermissions, _ = json.Marshal(permRaw)
		}
	case "item/tool/requestUserInput":
		approval.Kind = "user_input"
		approval.Title = "Input Requested"
		approval.Summary = "Codex needs your response to continue."
		approval.Questions = parseApprovalQuestions(envelope["questions"])
	}
	return approval
}

func buildApprovalResponse(approval PendingApproval, decision string, answers map[string]any) map[string]any {
	switch approval.Kind {
	case "permissions":
		scope := "turn"
		if decision == "accept_for_session" {
			scope = "session"
		}
		if decision == "accept" || decision == "accept_for_session" {
			var granted any = map[string]any{}
			if len(approval.RequestedPermissions) > 0 {
				_ = json.Unmarshal(approval.RequestedPermissions, &granted)
			}
			return map[string]any{"permissions": granted, "scope": scope}
		}
		return map[string]any{"permissions": map[string]any{}, "scope": "turn"}
	case "user_input":
		formatted := map[string]any{}
		for questionID, rawAns := range answers {
			switch typed := rawAns.(type) {
			case string:
				formatted[questionID] = map[string]any{"answers": []string{typed}}
			case []any:
				list := make([]string, 0, len(typed))
				for _, item := range typed {
					if strVal, ok := item.(string); ok {
						list = append(list, strVal)
					}
				}
				formatted[questionID] = map[string]any{"answers": list}
			case map[string]any:
				formatted[questionID] = typed
			}
		}
		return map[string]any{"answers": formatted}
	default:
		wireDecision := decision
		if decision == "accept_for_session" {
			wireDecision = "acceptForSession"
		}
		return map[string]any{"decision": wireDecision}
	}
}
