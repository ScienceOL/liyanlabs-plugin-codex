package auth

import (
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"
)

type JWTClaims struct {
	Email                   string
	AccountID               string
	PlanType                string
	WorkspaceName           string
	SubscriptionActiveUntil string
	UserID                  string
	ExpiresAt               time.Time
}

func ParseJWTClaims(rawTokens ...string) JWTClaims {
	merged := JWTClaims{}
	for _, token := range rawTokens {
		parsed := parseSingleJWT(token)
		if merged.Email == "" {
			merged.Email = parsed.Email
		}
		if merged.AccountID == "" {
			merged.AccountID = parsed.AccountID
		}
		if merged.PlanType == "" {
			merged.PlanType = parsed.PlanType
		}
		if merged.WorkspaceName == "" {
			merged.WorkspaceName = parsed.WorkspaceName
		}
		if merged.SubscriptionActiveUntil == "" {
			merged.SubscriptionActiveUntil = parsed.SubscriptionActiveUntil
		}
		if merged.UserID == "" {
			merged.UserID = parsed.UserID
		}
		if merged.ExpiresAt.IsZero() && !parsed.ExpiresAt.IsZero() {
			merged.ExpiresAt = parsed.ExpiresAt
		}
	}
	return merged
}

func parseSingleJWT(rawToken string) JWTClaims {
	segments := strings.Split(strings.TrimSpace(rawToken), ".")
	if len(segments) < 2 {
		return JWTClaims{}
	}
	payloadBytes, err := base64.RawURLEncoding.DecodeString(segments[1])
	if err != nil {
		return JWTClaims{}
	}
	var envelope map[string]any
	if err := json.Unmarshal(payloadBytes, &envelope); err != nil {
		return JWTClaims{}
	}
	claims := JWTClaims{}
	if emailVal, ok := envelope["email"].(string); ok {
		claims.Email = strings.TrimSpace(emailVal)
	}
	if expFloat, ok := envelope["exp"].(float64); ok && expFloat > 0 {
		claims.ExpiresAt = time.Unix(int64(expFloat), 0).UTC()
	}
	if profileMap, ok := envelope["https://api.openai.com/profile"].(map[string]any); ok {
		if claims.Email == "" {
			if emailVal, ok := profileMap["email"].(string); ok {
				claims.Email = strings.TrimSpace(emailVal)
			}
		}
	}
	if authMap, ok := envelope["https://api.openai.com/auth"].(map[string]any); ok {
		if accountVal, ok := authMap["chatgpt_account_id"].(string); ok {
			claims.AccountID = strings.TrimSpace(accountVal)
		}
		if planVal, ok := authMap["chatgpt_plan_type"].(string); ok {
			claims.PlanType = strings.TrimSpace(planVal)
		}
		if untilVal, ok := authMap["chatgpt_subscription_active_until"].(string); ok {
			claims.SubscriptionActiveUntil = strings.TrimSpace(untilVal)
		}
		if userVal, ok := authMap["chatgpt_user_id"].(string); ok {
			claims.UserID = strings.TrimSpace(userVal)
		}
		if orgs, ok := authMap["organizations"].([]any); ok {
			claims.WorkspaceName = extractDefaultOrgTitle(orgs)
		}
	}
	return claims
}

func extractDefaultOrgTitle(orgs []any) string {
	fallback := ""
	for _, rawOrg := range orgs {
		orgMap, ok := rawOrg.(map[string]any)
		if !ok {
			continue
		}
		title, _ := orgMap["title"].(string)
		title = strings.TrimSpace(title)
		if title == "" {
			continue
		}
		if fallback == "" {
			fallback = title
		}
		if isDefault, ok := orgMap["is_default"].(bool); ok && isDefault {
			return title
		}
	}
	return fallback
}
