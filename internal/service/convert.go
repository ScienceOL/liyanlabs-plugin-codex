package service

import (
	"github.com/scienceol/liyanlabs-plugin-codex/internal/appserver"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/auth"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/sessions"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/usage"
)

func applyWHAMSnapshotToAccount(dto *AccountStatusDTO, snapshot usage.WHAMSnapshot) {
	if snapshot.PlanType != "" {
		dto.PlanType = snapshot.PlanType
	}
	if snapshot.WorkspaceName != "" {
		dto.WorkspaceName = snapshot.WorkspaceName
	}
	if snapshot.AccountID != "" && dto.AccountID == "" {
		dto.AccountID = snapshot.AccountID
	}
	dto.CodexHeld = snapshot.CodexHeld
	dto.HoldReason = snapshot.HoldReason
	dto.OrdinaryUsageAllowed = snapshot.OrdinaryUsageAllowed
	dto.RateLimits = convertRateLimits(snapshot.RateLimits)
	if snapshot.Credits != nil {
		dto.Credits = &CreditsDTO{
			HasCredits:          snapshot.Credits.HasCredits,
			Unlimited:           snapshot.Credits.Unlimited,
			OverageLimitReached: snapshot.Credits.OverageLimitReached,
			Balance:             snapshot.Credits.Balance,
		}
	}
	if snapshot.SpendControl != nil {
		dto.SpendControl = &SpendControlDTO{
			Reached:          snapshot.SpendControl.Reached,
			Source:           snapshot.SpendControl.Source,
			Unit:             snapshot.SpendControl.Unit,
			Limit:            snapshot.SpendControl.Limit,
			Used:             snapshot.SpendControl.Used,
			Remaining:        snapshot.SpendControl.Remaining,
			UsedPercent:      snapshot.SpendControl.UsedPercent,
			RemainingPercent: snapshot.SpendControl.RemainingPercent,
			ResetsAt:         snapshot.SpendControl.ResetsAt,
		}
	}
	if len(snapshot.ModelUsage) > 0 {
		dto.ModelUsage = make(map[string]ModelUsageEntryDTO, len(snapshot.ModelUsage))
		for modelKey, entry := range snapshot.ModelUsage {
			dto.ModelUsage[modelKey] = ModelUsageEntryDTO{
				Available:          entry.Available,
				AvailableAt:        entry.AvailableAt,
				CreditsWouldEnable: entry.CreditsWouldEnable,
			}
		}
	}
	if snapshot.ResetCredits != nil {
		items := make([]ResetCreditItemDTO, 0, len(snapshot.ResetCredits.Credits))
		for _, item := range snapshot.ResetCredits.Credits {
			items = append(items, ResetCreditItemDTO{
				ID:        item.ID,
				ResetType: item.ResetType,
				Status:    item.Status,
				GrantedAt: item.GrantedAt,
				ExpiresAt: item.ExpiresAt,
			})
		}
		dto.ResetCredits = &ResetCreditsDTO{
			AvailableCount:           snapshot.ResetCredits.AvailableCount,
			ApplicableAvailableCount: snapshot.ResetCredits.ApplicableAvailableCount,
			Credits:                  items,
		}
	}
}

func convertRateLimits(limits *usage.RateLimits) *RateLimitsDTO {
	if limits == nil {
		return nil
	}
	dto := &RateLimitsDTO{
		LimitName: limits.LimitName,
		PlanType:  limits.PlanType,
	}
	if limits.Primary != nil {
		dto.Primary = &RateWindowDTO{
			UsedPercent:       limits.Primary.UsedPercent,
			WindowMinutes:     limits.Primary.WindowMinutes,
			ResetsAt:          limits.Primary.ResetsAt,
			ResetAfterSeconds: limits.Primary.ResetAfterSeconds,
		}
	}
	if limits.Secondary != nil {
		dto.Secondary = &RateWindowDTO{
			UsedPercent:       limits.Secondary.UsedPercent,
			WindowMinutes:     limits.Secondary.WindowMinutes,
			ResetsAt:          limits.Secondary.ResetsAt,
			ResetAfterSeconds: limits.Secondary.ResetAfterSeconds,
		}
	}
	return dto
}

func convertProfileUsage(profile *usage.ProfileUsage) *ProfileUsageDTO {
	if profile == nil {
		return nil
	}
	buckets := make([]DailyBucketDTO, 0, len(profile.DailyBuckets))
	for _, bucket := range profile.DailyBuckets {
		buckets = append(buckets, DailyBucketDTO{
			StartDate: bucket.StartDate,
			Tokens:    bucket.Tokens,
		})
	}
	return &ProfileUsageDTO{
		LifetimeTokens:    profile.LifetimeTokens,
		PeakDailyTokens:   profile.PeakDailyTokens,
		CurrentStreakDays: profile.CurrentStreakDays,
		LongestStreakDays: profile.LongestStreakDays,
		DailyBuckets:      buckets,
	}
}

func convertThreadSummary(summary sessions.ThreadSummary) ThreadSummaryDTO {
	return ThreadSummaryDTO{
		ID:              summary.ID,
		Title:           summary.Title,
		Preview:         summary.Preview,
		CWD:             summary.CWD,
		Model:           summary.Model,
		ModelProvider:   summary.ModelProvider,
		ReasoningEffort: summary.ReasoningEffort,
		CreatedAt:       summary.CreatedAt,
		UpdatedAt:       summary.UpdatedAt,
		Archived:        summary.Archived,
		TokensUsed:      summary.TokensUsed,
		Source:          summary.Source,
		Status:          summary.Status,
		ActiveExternal:  summary.ActiveExternal,
		ForkedFromID:    summary.ForkedFromID,
	}
}

func convertTurns(turns []sessions.ThreadTurn) []ThreadTurnDTO {
	result := make([]ThreadTurnDTO, 0, len(turns))
	for _, turn := range turns {
		items := make([]ThreadItemDTO, 0, len(turn.Items))
		for _, item := range turn.Items {
			items = append(items, convertTurnItem(item))
		}
		var usageDTO *TokenUsageDTO
		if turn.Usage != nil {
			usageDTO = &TokenUsageDTO{
				InputTokens:       turn.Usage.InputTokens,
				CachedInputTokens: turn.Usage.CachedInputTokens,
				OutputTokens:      turn.Usage.OutputTokens,
				ReasoningTokens:   turn.Usage.ReasoningTokens,
				TotalTokens:       turn.Usage.TotalTokens,
			}
		}
		result = append(result, ThreadTurnDTO{
			ID:          turn.ID,
			Index:       turn.Index,
			Status:      turn.Status,
			Model:       turn.Model,
			StartedAt:   turn.StartedAt,
			CompletedAt: turn.CompletedAt,
			Items:       items,
			Usage:       usageDTO,
		})
	}
	return result
}

func convertTurnItem(item sessions.TurnItem) ThreadItemDTO {
	return ThreadItemDTO{
		ID:        item.ID,
		Type:      item.Type,
		Text:      item.Text,
		Summary:   item.Summary,
		Command:   item.Command,
		Output:    item.Output,
		ExitCode:  item.ExitCode,
		Status:    item.Status,
		Path:      item.Path,
		Diff:      item.Diff,
		ToolName:  item.ToolName,
		Arguments: item.Arguments,
		Result:    item.Result,
	}
}

func convertApprovals(approvals []appserver.PendingApproval) []PendingApprovalDTO {
	result := make([]PendingApprovalDTO, 0, len(approvals))
	for _, approval := range approvals {
		result = append(result, convertSingleApproval(approval))
	}
	return result
}

func convertSingleApproval(approval appserver.PendingApproval) PendingApprovalDTO {
	var questions []ApprovalQuestionDTO
	if len(approval.Questions) > 0 {
		questions = make([]ApprovalQuestionDTO, 0, len(approval.Questions))
		for _, question := range approval.Questions {
			var options []ApprovalOptionDTO
			if len(question.Options) > 0 {
				options = make([]ApprovalOptionDTO, 0, len(question.Options))
				for _, option := range question.Options {
					options = append(options, ApprovalOptionDTO{
						Label:       option.Label,
						Description: option.Description,
					})
				}
			}
			questions = append(questions, ApprovalQuestionDTO{
				ID:       question.ID,
				Header:   question.Header,
				Question: question.Question,
				Options:  options,
			})
		}
	}
	return PendingApprovalDTO{
		ApprovalID: approval.ApprovalID,
		ThreadID:   approval.ThreadID,
		TurnID:     approval.TurnID,
		Kind:       approval.Kind,
		Title:      approval.Title,
		Summary:    approval.Summary,
		Command:    approval.Command,
		CWD:        approval.CWD,
		Paths:      approval.Paths,
		Diff:       approval.Diff,
		Questions:  questions,
		CreatedAt:  approval.CreatedAt,
	}
}

func convertPollEvents(events []appserver.PollEvent) []PollEventDTO {
	result := make([]PollEventDTO, 0, len(events))
	for _, ev := range events {
		dto := PollEventDTO{
			Cursor:     ev.Cursor,
			Type:       ev.Type,
			ItemID:     ev.ItemID,
			Text:       ev.Text,
			RateLimits: convertRateLimits(ev.RateLimits),
			Error:      ev.Error,
			Timestamp:  ev.Timestamp,
		}
		if ev.Item != nil {
			converted := convertTurnItem(*ev.Item)
			dto.Item = &converted
		}
		if ev.Usage != nil {
			dto.Usage = &TokenUsageDTO{
				InputTokens:       ev.Usage.InputTokens,
				CachedInputTokens: ev.Usage.CachedInputTokens,
				OutputTokens:      ev.Usage.OutputTokens,
				ReasoningTokens:   ev.Usage.ReasoningTokens,
				TotalTokens:       ev.Usage.TotalTokens,
			}
		}
		if ev.Approval != nil {
			converted := convertSingleApproval(*ev.Approval)
			dto.Approval = &converted
		}
		result = append(result, dto)
	}
	return result
}

func convertLoginStatus(status auth.LoginStatus) AuthLoginStateDTO {
	return AuthLoginStateDTO{
		LoginID:         status.LoginID,
		HomeID:          status.HomeID,
		Mode:            string(status.Mode),
		State:           string(status.State),
		VerificationURL: status.VerificationURL,
		UserCode:        status.UserCode,
		Email:           status.Email,
		PlanType:        status.PlanType,
		Error:           status.Error,
	}
}
