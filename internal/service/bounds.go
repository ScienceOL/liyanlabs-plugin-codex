package service

import (
	"encoding/json"
	"unicode/utf8"
)

const MaxPayloadBytes = 220 << 10

func BoundThreadReadDTO(dto ThreadReadDTO) ThreadReadDTO {
	if encodedSize(dto) <= MaxPayloadBytes {
		return dto
	}
	// Stage 1: compact heavy tool outputs/diffs/arguments while preserving full
	// user and assistant message prose.
	compactTraceDetails(&dto, 2048, 2048, 512)
	if encodedSize(dto) <= MaxPayloadBytes {
		return dto
	}

	// Stage 2: drop oldest turns first so recent turns keep intact prose.
	dropOldestTurnsToFit(&dto)
	if encodedSize(dto) <= MaxPayloadBytes {
		return dto
	}

	// Stage 3: tighter trace compaction on the remaining turn(s) and approvals.
	compactTraceDetails(&dto, 512, 1024, 0)
	for idx := range dto.PendingApprovals {
		dto.PendingApprovals[idx].Diff = shrinkText(dto.PendingApprovals[idx].Diff, 2048)
		dto.PendingApprovals[idx].Summary = shrinkText(dto.PendingApprovals[idx].Summary, 512)
	}
	if encodedSize(dto) <= MaxPayloadBytes || len(dto.Turns) == 0 {
		return dto
	}

	// Stage 4: single giant turn — drop oldest non-message traces first so user
	// prompt and assistant messages survive whenever possible.
	dto.Turns[0].Items = trimSingleTurnTraces(dto.Turns[0].Items, &dto)
	if encodedSize(dto) <= MaxPayloadBytes {
		return dto
	}

	// Stage 5: last-resort message prose compaction for an oversized single turn.
	for _, proseLimit := range []int{8192, 2048, 512, 256} {
		shrinkMessageText(&dto, proseLimit)
		if encodedSize(dto) <= MaxPayloadBytes {
			return dto
		}
	}
	items := dto.Turns[0].Items
	for len(items) > 2 && encodedSize(dto) > MaxPayloadBytes {
		dropCount := max(1, len(items)/4)
		if len(items)-dropCount < 2 {
			dropCount = len(items) - 2
		}
		trimmed := make([]ThreadItemDTO, 0, len(items)-dropCount)
		trimmed = append(trimmed, items[0])
		trimmed = append(trimmed, items[1+dropCount:]...)
		items = trimmed
		dto.Turns[0].Items = items
	}
	return dto
}

func dropOldestTurnsToFit(dto *ThreadReadDTO) {
	if len(dto.Turns) <= 1 {
		return
	}
	// Measure overhead without turns + per-turn sizes in one linear pass to
	// avoid O(N^2) repeated full-DTO marshaling on large rollouts.
	savedTurns := dto.Turns
	dto.Turns = nil
	overhead := encodedSize(*dto) + 16
	dto.Turns = savedTurns

	turnSizes := make([]int, len(savedTurns))
	total := overhead
	for idx := range savedTurns {
		size := encodedSize(savedTurns[idx]) + 1
		turnSizes[idx] = size
		total += size
	}
	startIdx := 0
	for startIdx < len(savedTurns)-1 && total > MaxPayloadBytes {
		total -= turnSizes[startIdx]
		startIdx++
	}
	if startIdx > 0 {
		dto.Turns = savedTurns[startIdx:]
		dto.HasMore = true
	}
	for len(dto.Turns) > 1 && encodedSize(*dto) > MaxPayloadBytes {
		dto.Turns = dto.Turns[1:]
		dto.HasMore = true
	}
}

func compactTraceDetails(dto *ThreadReadDTO, detailLimit int, reasoningLimit int, argsLimit int) {
	for turnIdx := range dto.Turns {
		for itemIdx := range dto.Turns[turnIdx].Items {
			item := &dto.Turns[turnIdx].Items[itemIdx]
			switch item.Type {
			case "user_message", "agent_message", "error":
				// Preserve full conversation prose in early stages.
			case "reasoning", "plan":
				item.Summary = shrinkText(item.Summary, reasoningLimit)
				item.Text = shrinkText(item.Text, reasoningLimit)
			default:
				item.Summary = shrinkText(item.Summary, detailLimit)
				item.Output = shrinkText(item.Output, detailLimit)
				item.Diff = shrinkText(item.Diff, detailLimit)
				item.Command = shrinkText(item.Command, detailLimit)
				item.Text = shrinkText(item.Text, detailLimit)
				item.Result = shrinkAnyResult(item.Result, detailLimit)
				if argsLimit <= 0 {
					item.Arguments = nil
				} else if item.Arguments != nil && encodedSize(item.Arguments) > argsLimit {
					item.Arguments = nil
				}
			}
		}
	}
}

func shrinkAnyResult(value any, limit int) any {
	if value == nil || limit <= 0 {
		return nil
	}
	if str, ok := value.(string); ok {
		return shrinkText(str, limit)
	}
	if encodedSize(value) > limit {
		return nil
	}
	return value
}

func shrinkMessageText(dto *ThreadReadDTO, limit int) {
	for turnIdx := range dto.Turns {
		for itemIdx := range dto.Turns[turnIdx].Items {
			item := &dto.Turns[turnIdx].Items[itemIdx]
			item.Text = shrinkText(item.Text, limit)
			item.Summary = shrinkText(item.Summary, min(limit, 512))
			item.Output = shrinkText(item.Output, min(limit, 256))
			item.Diff = shrinkText(item.Diff, min(limit, 256))
			item.Command = shrinkText(item.Command, min(limit, 256))
			item.Arguments = nil
			item.Result = nil
		}
	}
}

func isProseItemType(itemType string) bool {
	return itemType == "user_message" || itemType == "agent_message" || itemType == "error"
}

func trimSingleTurnTraces(items []ThreadItemDTO, dto *ThreadReadDTO) []ThreadItemDTO {
	if len(items) <= 2 {
		return items
	}
	traceIndices := make([]int, 0, len(items))
	for idx, item := range items {
		if !isProseItemType(item.Type) {
			traceIndices = append(traceIndices, idx)
		}
	}
	if len(traceIndices) == 0 {
		return items
	}
	dropTraces := 0
	for dropTraces < len(traceIndices) && encodedSize(*dto) > MaxPayloadBytes {
		step := max(1, (len(traceIndices)-dropTraces)/2)
		dropTraces += step
		dropSet := make(map[int]struct{}, dropTraces)
		for _, idx := range traceIndices[:dropTraces] {
			dropSet[idx] = struct{}{}
		}
		filtered := make([]ThreadItemDTO, 0, len(items)-dropTraces)
		for idx, item := range items {
			if _, dropped := dropSet[idx]; !dropped {
				filtered = append(filtered, item)
			}
		}
		dto.Turns[0].Items = filtered
	}
	return dto.Turns[0].Items
}

func BoundTurnPollDTO(dto TurnPollDTO) TurnPollDTO {
	if encodedSize(dto) <= MaxPayloadBytes {
		return dto
	}
	truncatedFlag := true
	for len(dto.Events) > 1 && encodedSize(dto) > MaxPayloadBytes {
		dto.Events = dto.Events[:len(dto.Events)-1]
		dto.Truncated = &truncatedFlag
	}
	if len(dto.Events) > 0 && dto.Truncated != nil && *dto.Truncated {
		dto.Cursor = dto.Events[len(dto.Events)-1].Cursor
	}
	if encodedSize(dto) > MaxPayloadBytes && len(dto.Events) == 1 {
		dto.Events[0].Text = shrinkText(dto.Events[0].Text, 4096)
		if dto.Events[0].Item != nil {
			dto.Events[0].Item.Text = shrinkText(dto.Events[0].Item.Text, 2048)
			dto.Events[0].Item.Output = shrinkText(dto.Events[0].Item.Output, 2048)
			dto.Events[0].Item.Diff = shrinkText(dto.Events[0].Item.Diff, 2048)
			dto.Events[0].Item.Arguments = nil
			dto.Events[0].Item.Result = nil
		}
		dto.Truncated = &truncatedFlag
	}
	if encodedSize(dto) > MaxPayloadBytes {
		for idx := range dto.PendingApprovals {
			dto.PendingApprovals[idx].Diff = shrinkText(dto.PendingApprovals[idx].Diff, 2048)
			dto.PendingApprovals[idx].Summary = shrinkText(dto.PendingApprovals[idx].Summary, 512)
		}
	}
	return dto
}

func encodedSize(value any) int {
	raw, err := json.Marshal(value)
	if err != nil {
		return 0
	}
	return len(raw)
}

func shrinkText(text string, limit int) string {
	if limit <= 0 || len(text) <= limit {
		return text
	}
	cut := limit
	for cut > 0 && !utf8.RuneStart(text[cut]) {
		cut--
	}
	return text[:cut] + "\n...[truncated]"
}
