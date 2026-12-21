package service

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/appserver"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/auth"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/sessions"
)

func (svc *Service) handleThreadStart(ctx context.Context, rawArgs json.RawMessage, callCtx CallContext) (TurnStartResultDTO, error) {
	var params struct {
		HomeID         string `json:"homeId"`
		CWD            string `json:"cwd"`
		Prompt         string `json:"prompt"`
		Model          string `json:"model"`
		Effort         string `json:"effort"`
		Sandbox        string `json:"sandbox"`
		ApprovalPolicy string `json:"approvalPolicy"`
		Profile        string `json:"profile"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return TurnStartResultDTO{}, err
	}
	prompt := strings.TrimSpace(params.Prompt)
	if prompt == "" {
		return TurnStartResultDTO{}, errors.New("prompt is required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return TurnStartResultDTO{}, err
	}
	client, err := svc.pool.Acquire(ctx, home)
	if err != nil {
		return TurnStartResultDTO{}, err
	}
	cwd := strings.TrimSpace(params.CWD)
	if cwd == "" {
		cwd = strings.TrimSpace(callCtx.WorkspaceWorkdir)
	}
	startParams := map[string]any{}
	if cwd != "" {
		startParams["cwd"] = cwd
	}
	if params.Model != "" {
		startParams["model"] = params.Model
	}
	if wireSandbox := mapSandboxMode(params.Sandbox); wireSandbox != "" {
		startParams["sandbox"] = wireSandbox
	}
	if wirePolicy := mapApprovalPolicy(params.ApprovalPolicy); wirePolicy != "" {
		startParams["approvalPolicy"] = wirePolicy
	}
	if params.Profile != "" {
		startParams["config"] = map[string]any{"profile": params.Profile}
	}
	rpcCtx, cancel := context.WithTimeout(ctx, 18*time.Second)
	defer cancel()

	threadRaw, err := client.Call(rpcCtx, "thread/start", startParams)
	if err != nil {
		return TurnStartResultDTO{}, err
	}
	threadID := extractNestedID(threadRaw, "thread")
	if threadID == "" {
		return TurnStartResultDTO{}, errors.New("codex thread/start returned empty thread id")
	}
	cursorBefore := client.Events().CurrentCursor(threadID)
	turnParams := buildTurnStartParams(threadID, prompt, params.Model, params.Effort, params.Sandbox, params.ApprovalPolicy)
	turnRaw, err := client.Call(rpcCtx, "turn/start", turnParams)
	if err != nil {
		return TurnStartResultDTO{}, err
	}
	turnID := extractNestedID(turnRaw, "turn")
	if turnID == "" {
		turnID = "turn-1"
	}
	client.Events().MarkTurnStarted(threadID, turnID)
	return TurnStartResultDTO{
		HomeID:   home.HomeID,
		ThreadID: threadID,
		TurnID:   turnID,
		Cursor:   cursorBefore,
		State:    "running",
	}, nil
}

func (svc *Service) handleTurnSend(ctx context.Context, rawArgs json.RawMessage) (TurnStartResultDTO, error) {
	var params struct {
		HomeID         string `json:"homeId"`
		ThreadID       string `json:"threadId"`
		Prompt         string `json:"prompt"`
		Model          string `json:"model"`
		Effort         string `json:"effort"`
		Sandbox        string `json:"sandbox"`
		ApprovalPolicy string `json:"approvalPolicy"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return TurnStartResultDTO{}, err
	}
	if strings.TrimSpace(params.ThreadID) == "" || strings.TrimSpace(params.Prompt) == "" {
		return TurnStartResultDTO{}, errors.New("threadId and prompt are required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return TurnStartResultDTO{}, err
	}
	client, err := svc.pool.Acquire(ctx, home)
	if err != nil {
		return TurnStartResultDTO{}, err
	}
	rpcCtx, cancel := context.WithTimeout(ctx, 18*time.Second)
	defer cancel()

	resumeParams := map[string]any{"threadId": params.ThreadID}
	if summary, lookupErr := svc.sessionStore.LookupThread(ctx, home.Dir, params.ThreadID); lookupErr == nil {
		if provider := appserver.ResolveResumeModelProvider(summary.ModelProvider, home.Config); provider != "" {
			resumeParams["modelProvider"] = provider
		}
	}
	if params.Model != "" {
		resumeParams["model"] = params.Model
	}
	if wireSandbox := mapSandboxMode(params.Sandbox); wireSandbox != "" {
		resumeParams["sandbox"] = wireSandbox
	}
	if wirePolicy := mapApprovalPolicy(params.ApprovalPolicy); wirePolicy != "" {
		resumeParams["approvalPolicy"] = wirePolicy
	}
	if _, err := client.Call(rpcCtx, "thread/resume", resumeParams); err != nil {
		return TurnStartResultDTO{}, err
	}
	cursorBefore := client.Events().CurrentCursor(params.ThreadID)
	turnParams := buildTurnStartParams(params.ThreadID, params.Prompt, params.Model, params.Effort, params.Sandbox, params.ApprovalPolicy)
	turnRaw, err := client.Call(rpcCtx, "turn/start", turnParams)
	if err != nil {
		return TurnStartResultDTO{}, err
	}
	turnID := extractNestedID(turnRaw, "turn")
	if turnID == "" {
		turnID = "turn-next"
	}
	client.Events().MarkTurnStarted(params.ThreadID, turnID)
	return TurnStartResultDTO{
		HomeID:   home.HomeID,
		ThreadID: params.ThreadID,
		TurnID:   turnID,
		Cursor:   cursorBefore,
		State:    "running",
	}, nil
}

func (svc *Service) handleTurnSteer(ctx context.Context, rawArgs json.RawMessage) (TurnSteerResultDTO, error) {
	var params struct {
		HomeID   string `json:"homeId"`
		ThreadID string `json:"threadId"`
		TurnID   string `json:"turnId"`
		Prompt   string `json:"prompt"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return TurnSteerResultDTO{}, err
	}
	if params.ThreadID == "" || params.TurnID == "" || strings.TrimSpace(params.Prompt) == "" {
		return TurnSteerResultDTO{}, errors.New("threadId, turnId, and prompt are required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return TurnSteerResultDTO{}, err
	}
	client, hasClient := svc.pool.GetExisting(home.HomeID)
	if !hasClient {
		return TurnSteerResultDTO{}, errors.New("no active Codex app-server session for this home")
	}
	rpcCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	_, err = client.Call(rpcCtx, "turn/steer", map[string]any{
		"threadId":       params.ThreadID,
		"expectedTurnId": params.TurnID,
		"input":          []map[string]any{{"type": "text", "text": params.Prompt}},
	})
	if err != nil {
		return TurnSteerResultDTO{}, err
	}
	return TurnSteerResultDTO{
		HomeID:   home.HomeID,
		ThreadID: params.ThreadID,
		TurnID:   params.TurnID,
		Steered:  true,
	}, nil
}

func (svc *Service) handleTurnInterrupt(ctx context.Context, rawArgs json.RawMessage) (TurnInterruptResultDTO, error) {
	var params struct {
		HomeID   string `json:"homeId"`
		ThreadID string `json:"threadId"`
		TurnID   string `json:"turnId"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return TurnInterruptResultDTO{}, err
	}
	if strings.TrimSpace(params.ThreadID) == "" {
		return TurnInterruptResultDTO{}, errors.New("threadId is required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return TurnInterruptResultDTO{}, err
	}
	client, hasClient := svc.pool.GetExisting(home.HomeID)
	if !hasClient {
		return TurnInterruptResultDTO{
			HomeID:      home.HomeID,
			ThreadID:    params.ThreadID,
			TurnID:      params.TurnID,
			Interrupted: true,
		}, nil
	}
	turnID := params.TurnID
	if turnID == "" {
		turnID = client.Events().Poll(params.ThreadID, 0).TurnID
	}
	rpcParams := map[string]any{"threadId": params.ThreadID}
	if turnID != "" {
		rpcParams["turnId"] = turnID
	}
	rpcCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	_, err = client.Call(rpcCtx, "turn/interrupt", rpcParams)
	if err != nil {
		return TurnInterruptResultDTO{}, err
	}
	client.Events().MarkTurnInterrupted(params.ThreadID)
	return TurnInterruptResultDTO{
		HomeID:      home.HomeID,
		ThreadID:    params.ThreadID,
		TurnID:      turnID,
		Interrupted: true,
	}, nil
}

func (svc *Service) handleApprovalRespond(rawArgs json.RawMessage) (ApprovalRespondResultDTO, error) {
	var params struct {
		HomeID     string         `json:"homeId"`
		ThreadID   string         `json:"threadId"`
		ApprovalID string         `json:"approvalId"`
		Decision   string         `json:"decision"`
		Answers    map[string]any `json:"answers"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return ApprovalRespondResultDTO{}, err
	}
	if params.ThreadID == "" || params.ApprovalID == "" || params.Decision == "" {
		return ApprovalRespondResultDTO{}, errors.New("threadId, approvalId, and decision are required")
	}
	home, err := svc.resolveHome(context.Background(), params.HomeID)
	if err != nil {
		return ApprovalRespondResultDTO{}, err
	}
	client, hasClient := svc.pool.GetExisting(home.HomeID)
	if !hasClient {
		return ApprovalRespondResultDTO{}, errors.New("no active Codex app-server session for approval response")
	}
	if err := client.ResolveApproval(params.ThreadID, params.ApprovalID, params.Decision, params.Answers); err != nil {
		return ApprovalRespondResultDTO{}, err
	}
	return ApprovalRespondResultDTO{
		HomeID:     home.HomeID,
		ThreadID:   params.ThreadID,
		ApprovalID: params.ApprovalID,
		Resolved:   true,
		Decision:   params.Decision,
	}, nil
}

func (svc *Service) handleThreadManage(ctx context.Context, rawArgs json.RawMessage) (ThreadManageResultDTO, error) {
	var params struct {
		HomeID   string `json:"homeId"`
		ThreadID string `json:"threadId"`
		Action   string `json:"action"`
		Name     string `json:"name"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return ThreadManageResultDTO{}, err
	}
	if strings.TrimSpace(params.ThreadID) == "" || strings.TrimSpace(params.Action) == "" {
		return ThreadManageResultDTO{}, errors.New("threadId and action are required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return ThreadManageResultDTO{}, err
	}
	switch params.Action {
	case "rename":
		trimmedName := strings.TrimSpace(params.Name)
		if trimmedName == "" {
			return ThreadManageResultDTO{}, errors.New("name is required for rename")
		}
		if client, clientErr := svc.pool.Acquire(ctx, home); clientErr == nil {
			rpcCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
			_, _ = client.Call(rpcCtx, "thread/name/set", map[string]any{"threadId": params.ThreadID, "name": trimmedName})
			cancel()
		}
		if err := sessions.AppendSessionIndexTitle(home.Dir, params.ThreadID, trimmedName); err != nil {
			return ThreadManageResultDTO{}, err
		}
		return ThreadManageResultDTO{
			HomeID:   home.HomeID,
			ThreadID: params.ThreadID,
			Action:   "rename",
			Title:    trimmedName,
		}, nil
	case "archive", "unarchive":
		archived := params.Action == "archive"
		rpcMethod := "thread/archive"
		if !archived {
			rpcMethod = "thread/unarchive"
		}
		handled := false
		if client, clientErr := svc.pool.Acquire(ctx, home); clientErr == nil {
			rpcCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
			_, rpcErr := client.Call(rpcCtx, rpcMethod, map[string]any{"threadId": params.ThreadID})
			cancel()
			if rpcErr == nil {
				handled = true
			}
		}
		if !handled {
			if err := sessions.UpdateLocalArchiveFlag(ctx, home.Dir, params.ThreadID, archived); err != nil {
				return ThreadManageResultDTO{}, err
			}
		}
		return ThreadManageResultDTO{
			HomeID:   home.HomeID,
			ThreadID: params.ThreadID,
			Action:   params.Action,
			Archived: &archived,
		}, nil
	case "fork":
		client, err := svc.pool.Acquire(ctx, home)
		if err != nil {
			return ThreadManageResultDTO{}, err
		}
		rpcCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
		defer cancel()
		forkRaw, err := client.Call(rpcCtx, "thread/fork", map[string]any{"threadId": params.ThreadID})
		if err != nil {
			return ThreadManageResultDTO{}, err
		}
		newThreadID := extractNestedID(forkRaw, "thread")
		if newThreadID == "" {
			return ThreadManageResultDTO{}, errors.New("codex thread/fork returned empty thread id")
		}
		return ThreadManageResultDTO{
			HomeID:      home.HomeID,
			ThreadID:    params.ThreadID,
			Action:      "fork",
			NewThreadID: newThreadID,
		}, nil
	default:
		return ThreadManageResultDTO{}, errors.New("unsupported thread manage action")
	}
}

func (svc *Service) handleAuthLoginStart(ctx context.Context, rawArgs json.RawMessage) (AuthLoginStateDTO, error) {
	var params struct {
		HomeID string `json:"homeId"`
		Mode   string `json:"mode"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return AuthLoginStateDTO{}, err
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return AuthLoginStateDTO{}, err
	}
	status, err := svc.loginManager.Start(ctx, auth.LoginTarget{
		HomeID:           home.HomeID,
		HomeDir:          home.Dir,
		CanonicalHomeDir: home.CanonicalDir,
		StoreMode:        home.Config.CLIAuthCredentialsStore,
	}, auth.LoginMode(params.Mode))
	if err != nil {
		return AuthLoginStateDTO{}, err
	}
	return convertLoginStatus(status), nil
}

func (svc *Service) handleAuthLoginCancel(rawArgs json.RawMessage) (AuthLoginCancelResultDTO, error) {
	var params struct {
		LoginID string `json:"loginId"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return AuthLoginCancelResultDTO{}, err
	}
	if strings.TrimSpace(params.LoginID) == "" {
		return AuthLoginCancelResultDTO{}, errors.New("loginId is required")
	}
	svc.loginManager.Cancel(params.LoginID)
	return AuthLoginCancelResultDTO{
		LoginID:   params.LoginID,
		Cancelled: true,
	}, nil
}

func (svc *Service) handleThreadDelete(ctx context.Context, rawArgs json.RawMessage) (ThreadDeleteResultDTO, error) {
	var params struct {
		HomeID   string `json:"homeId"`
		ThreadID string `json:"threadId"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return ThreadDeleteResultDTO{}, err
	}
	if strings.TrimSpace(params.ThreadID) == "" {
		return ThreadDeleteResultDTO{}, errors.New("threadId is required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return ThreadDeleteResultDTO{}, err
	}
	summary, _ := svc.sessionStore.LookupThread(ctx, home.Dir, params.ThreadID)
	rpcDeleted := false
	if client, clientErr := svc.pool.Acquire(ctx, home); clientErr == nil {
		rpcCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		_, rpcErr := client.Call(rpcCtx, "thread/delete", map[string]any{"threadId": params.ThreadID})
		cancel()
		if rpcErr == nil {
			rpcDeleted = true
		}
	}
	localErr := sessions.DeleteThreadArtifacts(ctx, home.Dir, params.ThreadID, summary.RolloutPath)
	if !rpcDeleted && localErr != nil {
		return ThreadDeleteResultDTO{}, localErr
	}
	return ThreadDeleteResultDTO{
		HomeID:   home.HomeID,
		ThreadID: params.ThreadID,
		Deleted:  true,
	}, nil
}

func (svc *Service) handleQuotaResetConsume(ctx context.Context, rawArgs json.RawMessage) (ResetConsumeResultDTO, error) {
	var params struct {
		HomeID   string `json:"homeId"`
		CreditID string `json:"creditId"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return ResetConsumeResultDTO{}, err
	}
	if strings.TrimSpace(params.CreditID) == "" {
		return ResetConsumeResultDTO{}, errors.New("creditId is required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return ResetConsumeResultDTO{}, err
	}
	creds, err := svc.refresher.EnsureFresh(ctx, home.Dir, home.CanonicalDir, home.Config.CLIAuthCredentialsStore, false)
	if err != nil {
		return ResetConsumeResultDTO{}, err
	}
	consumeRes, err := svc.usageClient.ConsumeResetCredit(ctx, home.HomeID, creds, params.CreditID)
	if err != nil {
		return ResetConsumeResultDTO{}, err
	}
	return ResetConsumeResultDTO{
		HomeID:       home.HomeID,
		CreditID:     params.CreditID,
		Code:         consumeRes.Code,
		WindowsReset: consumeRes.WindowsReset,
	}, nil
}

func mapApprovalPolicy(policy string) string {
	switch strings.TrimSpace(policy) {
	case "on-request", "never", "untrusted":
		return strings.TrimSpace(policy)
	default:
		return ""
	}
}

func mapSandboxMode(sandbox string) string {
	switch strings.TrimSpace(sandbox) {
	case "read-only", "readOnly":
		return "read-only"
	case "workspace-write", "workspaceWrite":
		return "workspace-write"
	case "danger-full-access", "dangerFullAccess":
		return "danger-full-access"
	default:
		return ""
	}
}

func mapSandboxPolicy(sandbox string) map[string]any {
	switch strings.TrimSpace(sandbox) {
	case "read-only", "readOnly":
		return map[string]any{"type": "readOnly"}
	case "workspace-write", "workspaceWrite":
		return map[string]any{"type": "workspaceWrite"}
	case "danger-full-access", "dangerFullAccess":
		return map[string]any{"type": "dangerFullAccess"}
	case "external-sandbox", "externalSandbox":
		return map[string]any{"type": "externalSandbox"}
	default:
		return nil
	}
}

func buildTurnStartParams(
	threadID string,
	prompt string,
	model string,
	effort string,
	sandbox string,
	approvalPolicy string,
) map[string]any {
	params := map[string]any{
		"threadId": threadID,
		"input":    []map[string]any{{"type": "text", "text": prompt}},
	}
	if model != "" {
		params["model"] = model
	}
	if effort != "" {
		params["effort"] = effort
	}
	if policy := mapSandboxPolicy(sandbox); policy != nil {
		params["sandboxPolicy"] = policy
	}
	if wirePolicy := mapApprovalPolicy(approvalPolicy); wirePolicy != "" {
		params["approvalPolicy"] = wirePolicy
	}
	return params
}

func extractNestedID(raw json.RawMessage, parentKey string) string {
	var envelope map[string]any
	if json.Unmarshal(raw, &envelope) != nil {
		return ""
	}
	if child, ok := envelope[parentKey].(map[string]any); ok {
		if idVal, ok := child["id"].(string); ok {
			return strings.TrimSpace(idVal)
		}
	}
	if idVal, ok := envelope["id"].(string); ok {
		return strings.TrimSpace(idVal)
	}
	return ""
}
