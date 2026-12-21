package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/appserver"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/auth"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/sessions"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/usage"
)

type CallContext struct {
	WorkspaceWorkdir string
}

type Options struct {
	ConfiguredHome   string
	ConfiguredBinary string
	IncludeWSL       bool
	Env              *discovery.EnvSnapshot
	HTTPClient       *http.Client
}

type Service struct {
	configuredHome   string
	configuredBinary string
	includeWSL       bool
	env              discovery.EnvSnapshot
	refresher        *auth.Refresher
	loginManager     *auth.LoginManager
	usageClient      *usage.Client
	sessionStore     *sessions.Store
	pool             *appserver.Pool

	probeMu     sync.Mutex
	cachedProbe *discovery.RuntimeProbe
	probeUntil  time.Time
}

func New(options Options) *Service {
	env := discovery.ResolveEnvironment()
	if options.Env != nil {
		env = *options.Env
	}
	httpClient := options.HTTPClient
	if httpClient == nil {
		httpClient = env.HTTPClient(12 * time.Second)
	}
	svc := &Service{
		configuredHome:   strings.TrimSpace(options.ConfiguredHome),
		configuredBinary: strings.TrimSpace(options.ConfiguredBinary),
		includeWSL:       options.IncludeWSL,
		env:              env,
		refresher:        auth.NewRefresher(httpClient),
		loginManager:     auth.NewLoginManager(httpClient),
		usageClient:      usage.NewClient(httpClient, ""),
		sessionStore:     sessions.NewStore(),
	}
	svc.pool = appserver.NewPool(func() (string, error) {
		probe := svc.probeRuntime(context.Background(), false)
		if !probe.Available || probe.BinaryPath == "" {
			return "", errors.New("Codex CLI is unavailable on this device")
		}
		if !probe.AppServerSupported {
			return "", errors.New("installed Codex CLI does not support app-server")
		}
		return probe.BinaryPath, nil
	}, env)
	return svc
}

func (svc *Service) Close() error {
	if svc.loginManager != nil {
		svc.loginManager.Close()
	}
	if svc.pool != nil {
		return svc.pool.Close()
	}
	return nil
}

func (svc *Service) SetPoolForTesting(pool *appserver.Pool) {
	svc.pool = pool
}

func (svc *Service) SetUsageBaseURLForTesting(baseURL string) {
	svc.usageClient.BaseURL = baseURL
}

func (svc *Service) SetAuthBaseURLForTesting(baseURL string, callbackAddr string) {
	svc.refresher.AuthBaseURL = baseURL
	svc.loginManager.AuthBaseURL = baseURL
	if callbackAddr != "" {
		svc.loginManager.CallbackAddr = callbackAddr
	}
	svc.loginManager.PollFloor = 20 * time.Millisecond
}

func (svc *Service) Dispatch(ctx context.Context, toolName string, rawArgs json.RawMessage, callCtx CallContext) (any, error) {
	switch toolName {
	case "codex.overview":
		return svc.handleOverview(ctx)
	case "codex.account.status":
		return svc.handleAccountStatus(ctx, rawArgs)
	case "codex.threads.list":
		return svc.handleThreadsList(ctx, rawArgs)
	case "codex.thread.read":
		return svc.handleThreadRead(ctx, rawArgs)
	case "codex.turn.poll":
		return svc.handleTurnPoll(ctx, rawArgs)
	case "codex.models.list":
		return svc.handleModelsList(ctx, rawArgs)
	case "codex.auth.login_status":
		return svc.handleAuthLoginStatus(rawArgs)
	case "codex.task.status":
		return svc.handleTaskStatus(ctx, rawArgs)
	case "codex.thread.start":
		return svc.handleThreadStart(ctx, rawArgs, callCtx)
	case "codex.turn.send":
		return svc.handleTurnSend(ctx, rawArgs)
	case "codex.turn.steer":
		return svc.handleTurnSteer(ctx, rawArgs)
	case "codex.turn.interrupt":
		return svc.handleTurnInterrupt(ctx, rawArgs)
	case "codex.approval.respond":
		return svc.handleApprovalRespond(rawArgs)
	case "codex.thread.manage":
		return svc.handleThreadManage(ctx, rawArgs)
	case "codex.auth.login_start":
		return svc.handleAuthLoginStart(ctx, rawArgs)
	case "codex.auth.login_cancel":
		return svc.handleAuthLoginCancel(rawArgs)
	case "codex.thread.delete":
		return svc.handleThreadDelete(ctx, rawArgs)
	case "codex.quota.reset_consume":
		return svc.handleQuotaResetConsume(ctx, rawArgs)
	default:
		return nil, fmt.Errorf("unknown codex tool: %s", toolName)
	}
}

func (svc *Service) probeRuntime(ctx context.Context, force bool) discovery.RuntimeProbe {
	svc.probeMu.Lock()
	if !force && svc.cachedProbe != nil && time.Now().Before(svc.probeUntil) {
		probe := *svc.cachedProbe
		svc.probeMu.Unlock()
		return probe
	}
	svc.probeMu.Unlock()

	probe := discovery.ProbeBinary(ctx, svc.configuredBinary, svc.env)
	if probe.Version != "" {
		svc.usageClient.Version = probe.Version
	}
	svc.probeMu.Lock()
	svc.cachedProbe = &probe
	svc.probeUntil = time.Now().Add(45 * time.Second)
	svc.probeMu.Unlock()
	return probe
}

func (svc *Service) discoverHomes(ctx context.Context) ([]discovery.Home, string) {
	return discovery.DiscoverHomes(ctx, discovery.HomeOptions{
		ConfiguredHome: svc.configuredHome,
		IncludeWSL:     svc.includeWSL,
		Env:            svc.env,
	})
}

func (svc *Service) resolveHome(ctx context.Context, requestedHomeID string) (discovery.Home, error) {
	homes, defaultHomeID := svc.discoverHomes(ctx)
	if len(homes) == 0 {
		return discovery.Home{}, errors.New("no Codex home directory found on this device")
	}
	targetID := strings.TrimSpace(requestedHomeID)
	if targetID == "" {
		targetID = defaultHomeID
	}
	for _, home := range homes {
		if home.HomeID == targetID {
			return home, nil
		}
	}
	return discovery.Home{}, fmt.Errorf("codex home not found: %s", targetID)
}

func decodeToolArgs(raw json.RawMessage, target any) error {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" {
		return nil
	}
	return json.Unmarshal([]byte(trimmed), target)
}
