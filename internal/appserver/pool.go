package appserver

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
)

const (
	DefaultMaxClients = 4
	DefaultIdleTTL    = 10 * time.Minute
)

type Pool struct {
	MaxClients int
	IdleTTL    time.Duration
	SpawnFunc  func(ctx context.Context, home discovery.Home) (*Client, error)

	mu      sync.Mutex
	clients map[string]*Client
	closed  bool
}

func NewPool(resolveBinary func() (string, error), env discovery.EnvSnapshot) *Pool {
	return &Pool{
		MaxClients: DefaultMaxClients,
		IdleTTL:    DefaultIdleTTL,
		clients:    map[string]*Client{},
		SpawnFunc: func(ctx context.Context, home discovery.Home) (*Client, error) {
			binaryPath, err := resolveBinary()
			if err != nil {
				return nil, err
			}
			return SpawnClient(ctx, binaryPath, home, env)
		},
	}
}

func (pool *Pool) Acquire(ctx context.Context, home discovery.Home) (*Client, error) {
	pool.mu.Lock()
	if pool.closed {
		pool.mu.Unlock()
		return nil, errors.New("app-server pool is closed")
	}
	pool.evictIdleLocked()
	if existing, exists := pool.clients[home.HomeID]; exists && !existing.IsClosed() {
		existing.touch()
		pool.mu.Unlock()
		return existing, nil
	}
	delete(pool.clients, home.HomeID)
	pool.evictForCapacityLocked()
	spawnFunc := pool.SpawnFunc
	pool.mu.Unlock()

	client, err := spawnFunc(ctx, home)
	if err != nil {
		return nil, err
	}

	pool.mu.Lock()
	if pool.closed {
		pool.mu.Unlock()
		_ = client.Close()
		return nil, errors.New("app-server pool is closed")
	}
	if existing, exists := pool.clients[home.HomeID]; exists && !existing.IsClosed() {
		pool.mu.Unlock()
		_ = client.Close()
		return existing, nil
	}
	pool.clients[home.HomeID] = client
	pool.mu.Unlock()
	return client, nil
}

func (pool *Pool) GetExisting(homeID string) (*Client, bool) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	client, exists := pool.clients[homeID]
	if !exists || client.IsClosed() {
		return nil, false
	}
	return client, true
}

func (pool *Pool) Close() error {
	pool.mu.Lock()
	pool.closed = true
	toClose := make([]*Client, 0, len(pool.clients))
	for homeID, client := range pool.clients {
		toClose = append(toClose, client)
		delete(pool.clients, homeID)
	}
	pool.mu.Unlock()
	for _, client := range toClose {
		_ = client.Close()
	}
	return nil
}

func (pool *Pool) evictIdleLocked() {
	idleTTL := pool.IdleTTL
	if idleTTL <= 0 {
		idleTTL = DefaultIdleTTL
	}
	cutoff := time.Now().Add(-idleTTL)
	for homeID, client := range pool.clients {
		if client.IsClosed() {
			delete(pool.clients, homeID)
			continue
		}
		if client.LastUsed().Before(cutoff) && !client.Events().HasActiveWork() {
			delete(pool.clients, homeID)
			go func(target *Client) { _ = target.Close() }(client)
		}
	}
}

func (pool *Pool) evictForCapacityLocked() {
	maxClients := pool.MaxClients
	if maxClients <= 0 {
		maxClients = DefaultMaxClients
	}
	for len(pool.clients) >= maxClients {
		var oldestID string
		var oldestTime time.Time
		for homeID, client := range pool.clients {
			if client.Events().HasActiveWork() {
				continue
			}
			lastUsed := client.LastUsed()
			if oldestID == "" || lastUsed.Before(oldestTime) {
				oldestID = homeID
				oldestTime = lastUsed
			}
		}
		if oldestID == "" {
			return
		}
		victim := pool.clients[oldestID]
		delete(pool.clients, oldestID)
		go func(target *Client) { _ = target.Close() }(victim)
	}
}

func ResolveResumeModelProvider(savedProvider string, cfg discovery.CodexConfig) string {
	if cfg.KnownProvider(savedProvider) {
		return savedProvider
	}
	return ""
}
