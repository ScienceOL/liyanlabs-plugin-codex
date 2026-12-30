package service

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/appserver"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/auth"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/sessions"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/usage"
)

func (svc *Service) handleOverview(ctx context.Context) (OverviewDTO, error) {
	probe := svc.probeRuntime(ctx, false)
	homes, defaultHomeID := svc.discoverHomes(ctx)
	summaries := make([]HomeSummaryDTO, 0, len(homes))
	for _, home := range homes {
		creds, _ := auth.LoadCredentials(home.Dir, home.CanonicalDir, home.Config.CLIAuthCredentialsStore)
		profiles := home.Profiles
		if profiles == nil {
			profiles = []string{}
		}
		summaries = append(summaries, HomeSummaryDTO{
			HomeID:          home.HomeID,
			Label:           home.Label,
			Kind:            string(home.Kind),
			Distro:          home.Distro,
			Profiles:        profiles,
			DefaultModel:    home.Config.Model,
			DefaultProvider: home.Config.ModelProvider,
			MagpieDetected:  home.MagpieDetected,
			AuthMode:        string(creds.Mode),
			Email:           creds.Claims.Email,
			PlanType:        creds.Claims.PlanType,
		})
	}
	return OverviewDTO{
		Runtime: RuntimeStatusDTO{
			Available:          probe.Available,
			Version:            probe.Version,
			AppServerSupported: probe.AppServerSupported,
			Error:              probe.Error,
		},
		DefaultHomeID: defaultHomeID,
		Homes:         summaries,
	}, nil
}

func (svc *Service) handleAccountStatus(ctx context.Context, rawArgs json.RawMessage) (AccountStatusDTO, error) {
	var params struct {
		HomeID  string `json:"homeId"`
		Refresh bool   `json:"refresh"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return AccountStatusDTO{}, err
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return AccountStatusDTO{}, err
	}
	warnings := []string{}
	creds, loadErr := svc.refresher.EnsureFresh(ctx, home.Dir, home.CanonicalDir, home.Config.CLIAuthCredentialsStore, params.Refresh)
	if loadErr != nil {
		warnings = append(warnings, "Credential refresh warning: "+loadErr.Error())
		creds, _ = auth.LoadCredentials(home.Dir, home.CanonicalDir, home.Config.CLIAuthCredentialsStore)
	}

	localStats, localProfile := usage.ReadLocalStats(ctx, home.Dir)
	magpieStatus, magpieFallback := usage.InspectMagpie(ctx, home, svc.env, creds.AccountID)

	dto := AccountStatusDTO{
		HomeID:                  home.HomeID,
		AuthMode:                string(creds.Mode),
		Email:                   creds.Claims.Email,
		AccountID:               creds.AccountID,
		PlanType:                creds.Claims.PlanType,
		WorkspaceName:           creds.Claims.WorkspaceName,
		SubscriptionActiveUntil: creds.Claims.SubscriptionActiveUntil,
		LocalStats: LocalStatsDTO{
			TotalThreads:  localStats.TotalThreads,
			TotalTokens:   localStats.TotalTokens,
			ActiveThreads: localStats.ActiveThreads,
		},
		ProfileUsage: convertProfileUsage(localProfile),
		FetchedAt:    time.Now().UTC().Format(time.RFC3339),
	}
	if magpieStatus.Detected || magpieStatus.GatewayConfigured {
		dto.Magpie = &MagpieStatusDTO{
			Detected:          magpieStatus.Detected,
			GatewayConfigured: magpieStatus.GatewayConfigured,
			GatewayReachable:  magpieStatus.GatewayReachable,
			BaseURL:           magpieStatus.BaseURL,
			QuotaSyncedAt:     magpieStatus.QuotaSyncedAt,
		}
	}

	if creds.Mode == auth.AuthModeChatGPT && creds.AccessToken != "" {
		whamCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
		snapshot, whamErr := svc.usageClient.FetchUsage(whamCtx, home.HomeID, creds, params.Refresh)
		cancel()
		if whamErr == nil {
			applyWHAMSnapshotToAccount(&dto, snapshot)
		} else {
			warnings = append(warnings, "Live ChatGPT quota fetch unavailable; showing local/cached state.")
			if magpieFallback != nil {
				applyWHAMSnapshotToAccount(&dto, *magpieFallback)
			}
		}
	}
	if len(warnings) > 0 {
		dto.Warnings = warnings
	}
	return dto, nil
}

func (svc *Service) handleThreadsList(ctx context.Context, rawArgs json.RawMessage) (ThreadsListDTO, error) {
	var params struct {
		HomeID        string `json:"homeId"`
		Cursor        string `json:"cursor"`
		Limit         int    `json:"limit"`
		CWD           string `json:"cwd"`
		Archived      *bool  `json:"archived"`
		Search        string `json:"search"`
		ModelProvider string `json:"modelProvider"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return ThreadsListDTO{}, err
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return ThreadsListDTO{}, err
	}
	listRes, err := svc.sessionStore.ListThreads(ctx, home.Dir, sessions.ListFilter{
		Cursor:        params.Cursor,
		Limit:         params.Limit,
		CWD:           params.CWD,
		Archived:      params.Archived,
		Search:        params.Search,
		ModelProvider: params.ModelProvider,
	})
	if err != nil {
		return ThreadsListDTO{}, err
	}
	activeClient, hasClient := svc.pool.GetExisting(home.HomeID)
	threads := make([]ThreadSummaryDTO, 0, len(listRes.Threads))
	for _, summary := range listRes.Threads {
		item := convertThreadSummary(summary)
		if hasClient {
			poll := activeClient.Events().Poll(summary.ID, 0)
			if poll.State == "running" {
				item.Status = "running"
			} else if poll.State == "failed" {
				item.Status = "error"
			}
		}
		threads = append(threads, item)
	}
	workspaces := listRes.Workspaces
	if workspaces == nil {
		workspaces = []string{}
	}
	total := listRes.Total
	return ThreadsListDTO{
		HomeID:     home.HomeID,
		Threads:    threads,
		NextCursor: listRes.NextCursor,
		Workspaces: workspaces,
		Total:      &total,
	}, nil
}

func (svc *Service) handleThreadRead(ctx context.Context, rawArgs json.RawMessage) (ThreadReadDTO, error) {
	var params struct {
		HomeID     string `json:"homeId"`
		ThreadID   string `json:"threadId"`
		TurnOffset int    `json:"turnOffset"`
		Limit      int    `json:"limit"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return ThreadReadDTO{}, err
	}
	if strings.TrimSpace(params.ThreadID) == "" {
		return ThreadReadDTO{}, errors.New("threadId is required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return ThreadReadDTO{}, err
	}
	summary, lookupErr := svc.sessionStore.LookupThread(ctx, home.Dir, params.ThreadID)
	var pollSnap *appserver.PollSnapshot
	if client, hasClient := svc.pool.GetExisting(home.HomeID); hasClient {
		snap := client.Events().Poll(params.ThreadID, 0)
		if snap.TurnID != "" || snap.State != "idle" || len(snap.PendingApprovals) > 0 {
			pollSnap = &snap
		}
	}
	if lookupErr != nil && pollSnap == nil {
		return ThreadReadDTO{}, errors.New("codex thread not found")
	}
	var threadDTO ThreadSummaryDTO
	var turns []ThreadTurnDTO
	totalTurns := 0
	hasMore := false
	if lookupErr == nil {
		threadDTO = convertThreadSummary(summary)
		rawTurns, total, more, readErr := svc.sessionStore.ReadTurns(summary.RolloutPath, params.TurnOffset, params.Limit)
		if readErr == nil {
			turns = convertTurns(rawTurns)
			totalTurns = total
			hasMore = more
		}
	} else {
		nowISO := time.Now().UTC().Format(time.RFC3339)
		threadDTO = ThreadSummaryDTO{
			ID:        params.ThreadID,
			Title:     params.ThreadID,
			CreatedAt: nowISO,
			UpdatedAt: nowISO,
			Status:    "running",
		}
	}
	if turns == nil {
		turns = []ThreadTurnDTO{}
	}
	dto := ThreadReadDTO{
		HomeID:           home.HomeID,
		Thread:           threadDTO,
		Turns:            turns,
		TotalTurns:       totalTurns,
		HasMore:          hasMore,
		PendingApprovals: []PendingApprovalDTO{},
	}
	if pollSnap != nil {
		dto.PendingApprovals = convertApprovals(pollSnap.PendingApprovals)
		if pollSnap.State == "running" && pollSnap.TurnID != "" {
			dto.Thread.Status = "running"
			dto.ActiveTurn = &ActiveTurnDTO{
				TurnID:    pollSnap.TurnID,
				State:     pollSnap.State,
				Cursor:    pollSnap.Cursor,
				StartedAt: pollSnap.StartedAt,
			}
		} else if pollSnap.State == "failed" {
			dto.Thread.Status = "error"
		}
	}
	return BoundThreadReadDTO(dto), nil
}

func (svc *Service) handleTurnPoll(ctx context.Context, rawArgs json.RawMessage) (TurnPollDTO, error) {
	var params struct {
		HomeID      string `json:"homeId"`
		ThreadID    string `json:"threadId"`
		AfterCursor int64  `json:"afterCursor"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return TurnPollDTO{}, err
	}
	if strings.TrimSpace(params.ThreadID) == "" {
		return TurnPollDTO{}, errors.New("threadId is required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return TurnPollDTO{}, err
	}
	client, hasClient := svc.pool.GetExisting(home.HomeID)
	if !hasClient {
		return TurnPollDTO{
			HomeID:           home.HomeID,
			ThreadID:         params.ThreadID,
			State:            "idle",
			Cursor:           params.AfterCursor,
			Events:           []PollEventDTO{},
			PendingApprovals: []PendingApprovalDTO{},
		}, nil
	}
	snap := client.Events().Poll(params.ThreadID, params.AfterCursor)
	dto := TurnPollDTO{
		HomeID:           home.HomeID,
		ThreadID:         params.ThreadID,
		TurnID:           snap.TurnID,
		State:            snap.State,
		Cursor:           snap.Cursor,
		Events:           convertPollEvents(snap.Events),
		PendingApprovals: convertApprovals(snap.PendingApprovals),
	}
	if snap.Truncated {
		flag := true
		dto.Truncated = &flag
	}
	return BoundTurnPollDTO(dto), nil
}

func (svc *Service) handleModelsList(ctx context.Context, rawArgs json.RawMessage) (ModelsListDTO, error) {
	var params struct {
		HomeID string `json:"homeId"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return ModelsListDTO{}, err
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return ModelsListDTO{}, err
	}
	models := loadLocalCatalogModels(home)
	if len(models) == 0 {
		if client, hasClient := svc.pool.GetExisting(home.HomeID); hasClient {
			rpcCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
			rawResp, rpcErr := client.Call(rpcCtx, "model/list", map[string]any{})
			cancel()
			if rpcErr == nil {
				models = parseRPCModelList(rawResp)
			}
		}
	}
	if len(models) == 0 {
		models = fallbackModelCatalog()
	}
	return ModelsListDTO{
		HomeID:        home.HomeID,
		DefaultModel:  home.Config.Model,
		DefaultEffort: home.Config.ModelReasoningEffort,
		Models:        models,
	}, nil
}

func (svc *Service) handleAuthLoginStatus(rawArgs json.RawMessage) (AuthLoginStateDTO, error) {
	var params struct {
		LoginID string `json:"loginId"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return AuthLoginStateDTO{}, err
	}
	if strings.TrimSpace(params.LoginID) == "" {
		return AuthLoginStateDTO{}, errors.New("loginId is required")
	}
	status, exists := svc.loginManager.Status(params.LoginID)
	if !exists {
		return AuthLoginStateDTO{}, errors.New("login session not found")
	}
	return convertLoginStatus(status), nil
}

func (svc *Service) handleTaskStatus(ctx context.Context, rawArgs json.RawMessage) (TaskStatusDTO, error) {
	var params struct {
		HomeID   string `json:"homeId"`
		ThreadID string `json:"threadId"`
		TurnID   string `json:"turnId"`
	}
	if err := decodeToolArgs(rawArgs, &params); err != nil {
		return TaskStatusDTO{}, err
	}
	if strings.TrimSpace(params.ThreadID) == "" {
		return TaskStatusDTO{}, errors.New("threadId is required")
	}
	home, err := svc.resolveHome(ctx, params.HomeID)
	if err != nil {
		return TaskStatusDTO{}, err
	}
	if client, hasClient := svc.pool.GetExisting(home.HomeID); hasClient {
		snap := client.Events().Poll(params.ThreadID, 0)
		if snap.State != "idle" || snap.TurnID != "" {
			turnID := params.TurnID
			if turnID == "" {
				turnID = snap.TurnID
			}
			return TaskStatusDTO{
				HomeID:                home.HomeID,
				ThreadID:              params.ThreadID,
				TurnID:                turnID,
				State:                 snap.State,
				Answer:                shrinkText(snap.LastAnswer, 8192),
				PendingApprovalsCount: len(snap.PendingApprovals),
				TokensUsed:            snap.TokensUsed,
				Error:                 snap.LastError,
			}, nil
		}
	}
	summary, lookupErr := svc.sessionStore.LookupThread(ctx, home.Dir, params.ThreadID)
	if lookupErr != nil {
		return TaskStatusDTO{}, errors.New("codex thread not found")
	}
	state := "completed"
	if summary.ActiveExternal {
		state = "running"
	}
	answer := ""
	if turns, _, _, readErr := svc.sessionStore.ReadTurns(summary.RolloutPath, 0, 10); readErr == nil && len(turns) > 0 {
		for turnIdx := len(turns) - 1; turnIdx >= 0 && answer == ""; turnIdx-- {
			items := turns[turnIdx].Items
			for idx := len(items) - 1; idx >= 0; idx-- {
				if items[idx].Type == "agent_message" && items[idx].Text != "" {
					answer = shrinkText(items[idx].Text, 8192)
					break
				}
			}
		}
	}
	return TaskStatusDTO{
		HomeID:                home.HomeID,
		ThreadID:              params.ThreadID,
		TurnID:                params.TurnID,
		State:                 state,
		Answer:                answer,
		PendingApprovalsCount: 0,
		TokensUsed:            summary.TokensUsed,
	}, nil
}

func loadLocalCatalogModels(home discovery.Home) []ModelInfoDTO {
	candidates := []string{}
	if strings.TrimSpace(home.Config.ModelCatalogJSON) != "" {
		catalogPath := home.Config.ModelCatalogJSON
		if !filepath.IsAbs(catalogPath) {
			catalogPath = filepath.Join(home.Dir, catalogPath)
		}
		candidates = append(candidates, catalogPath)
	}
	candidates = append(candidates,
		filepath.Join(home.Dir, "models_cache.json"),
		filepath.Join(home.Dir, "magpie-models.json"),
	)
	for _, filePath := range candidates {
		raw, err := os.ReadFile(filePath)
		if err != nil {
			continue
		}
		if parsed := parseModelCatalogJSON(raw); len(parsed) > 0 {
			return parsed
		}
	}
	return nil
}

func parseModelCatalogJSON(raw []byte) []ModelInfoDTO {
	var doc struct {
		Models []struct {
			Slug                     string `json:"slug"`
			ID                       string `json:"id"`
			Model                    string `json:"model"`
			DisplayName              string `json:"display_name"`
			DisplayNameCamel         string `json:"displayName"`
			Description              string `json:"description"`
			DefaultReasoningLevel    string `json:"default_reasoning_level"`
			DefaultReasoningEffort   string `json:"defaultReasoningEffort"`
			SupportedReasoningLevels []struct {
				Effort string `json:"effort"`
			} `json:"supported_reasoning_levels"`
			SupportedReasoningEfforts []struct {
				ReasoningEffort string `json:"reasoningEffort"`
			} `json:"supportedReasoningEfforts"`
		} `json:"models"`
	}
	if json.Unmarshal(raw, &doc) != nil || len(doc.Models) == 0 {
		return nil
	}
	result := make([]ModelInfoDTO, 0, len(doc.Models))
	for _, entry := range doc.Models {
		modelID := strings.TrimSpace(entry.Slug)
		if modelID == "" {
			modelID = strings.TrimSpace(entry.ID)
		}
		if modelID == "" {
			modelID = strings.TrimSpace(entry.Model)
		}
		if modelID == "" {
			continue
		}
		displayName := strings.TrimSpace(entry.DisplayName)
		if displayName == "" {
			displayName = strings.TrimSpace(entry.DisplayNameCamel)
		}
		if displayName == "" {
			displayName = modelID
		}
		efforts := []string{}
		for _, level := range entry.SupportedReasoningLevels {
			if trimmed := strings.TrimSpace(level.Effort); trimmed != "" {
				efforts = append(efforts, trimmed)
			}
		}
		for _, level := range entry.SupportedReasoningEfforts {
			if trimmed := strings.TrimSpace(level.ReasoningEffort); trimmed != "" {
				efforts = append(efforts, trimmed)
			}
		}
		if len(efforts) == 0 {
			efforts = []string{"low", "medium", "high"}
		}
		defaultEffort := strings.TrimSpace(entry.DefaultReasoningLevel)
		if defaultEffort == "" {
			defaultEffort = strings.TrimSpace(entry.DefaultReasoningEffort)
		}
		result = append(result, ModelInfoDTO{
			ID:            modelID,
			DisplayName:   displayName,
			Description:   strings.TrimSpace(entry.Description),
			Efforts:       efforts,
			DefaultEffort: defaultEffort,
		})
	}
	return result
}

func parseRPCModelList(raw json.RawMessage) []ModelInfoDTO {
	var resp struct {
		Data []json.RawMessage `json:"data"`
	}
	if json.Unmarshal(raw, &resp) != nil || len(resp.Data) == 0 {
		return nil
	}
	wrapped, err := json.Marshal(map[string]any{"models": resp.Data})
	if err != nil {
		return nil
	}
	return parseModelCatalogJSON(wrapped)
}

func fallbackModelCatalog() []ModelInfoDTO {
	return []ModelInfoDTO{
		{ID: "gpt-5.4", DisplayName: "GPT-5.4", Description: "Flagship reasoning and coding model", Efforts: []string{"low", "medium", "high", "xhigh"}, DefaultEffort: "medium"},
		{ID: "gpt-5.3-codex", DisplayName: "GPT-5.3 Codex", Description: "Agentic software engineering model", Efforts: []string{"low", "medium", "high", "xhigh"}, DefaultEffort: "medium"},
		{ID: "gpt-5.3-codex-spark", DisplayName: "GPT-5.3 Codex Spark", Description: "Fast low-latency coding model", Efforts: []string{"low", "medium", "high"}, DefaultEffort: "low"},
		{ID: "gpt-5.2-codex", DisplayName: "GPT-5.2 Codex", Description: "Balanced Codex model", Efforts: []string{"low", "medium", "high"}, DefaultEffort: "medium"},
	}
}
