package appserver

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os/exec"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/discovery"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/process"
)

type Client struct {
	homeID    string
	homeDir   string
	cmd       *exec.Cmd
	guard     *process.Guard
	stdin     io.WriteCloser
	events    *EventHub
	nextID    atomic.Int64
	writeMu   sync.Mutex
	pendingMu sync.Mutex
	pending   map[int64]chan rpcResult
	closedCh  chan struct{}
	closeOnce sync.Once
	lastUsed  atomic.Int64
}

type rpcResult struct {
	result json.RawMessage
	err    error
}

type rpcInbound struct {
	ID     json.RawMessage `json:"id,omitempty"`
	Method string          `json:"method,omitempty"`
	Params json.RawMessage `json:"params,omitempty"`
	Result json.RawMessage `json:"result,omitempty"`
	Error  *rpcError       `json:"error,omitempty"`
}

type rpcError struct {
	Code    int64           `json:"code"`
	Message string          `json:"message"`
	Data    json.RawMessage `json:"data,omitempty"`
}

func SpawnClient(
	ctx context.Context,
	binaryPath string,
	home discovery.Home,
	env discovery.EnvSnapshot,
	extraArgs ...string,
) (*Client, error) {
	args := extraArgs
	if len(args) == 0 {
		args = []string{"app-server", "--listen", "stdio://"}
	}
	command := exec.Command(binaryPath, args...)
	command.Env = env.ChildEnv(home.Dir)
	process.PrepareCommand(command)

	stdinPipe, err := command.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdoutPipe, err := command.StdoutPipe()
	if err != nil {
		_ = stdinPipe.Close()
		return nil, err
	}
	stderrPipe, err := command.StderrPipe()
	if err != nil {
		_ = stdinPipe.Close()
		_ = stdoutPipe.Close()
		return nil, err
	}
	if err := command.Start(); err != nil {
		return nil, err
	}
	guard, _ := process.Attach(command)
	client := &Client{
		homeID:   home.HomeID,
		homeDir:  home.Dir,
		cmd:      command,
		guard:    guard,
		stdin:    stdinPipe,
		events:   NewEventHub(),
		pending:  map[int64]chan rpcResult{},
		closedCh: make(chan struct{}),
	}
	client.touch()

	go func() {
		_, _ = io.Copy(io.Discard, stderrPipe)
	}()
	go client.readLoop(stdoutPipe)

	initCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	initParams := map[string]any{
		"clientInfo": map[string]string{
			"name":    "liyanlabs-plugin-codex",
			"title":   "LiyanLabs Codex Plugin",
			"version": "3.0.1",
		},
		"capabilities": map[string]any{
			"experimentalApi": true,
		},
	}
	if _, err := client.Call(initCtx, "initialize", initParams); err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("codex app-server initialize failed: %w", err)
	}
	if err := client.Notify("initialized", nil); err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("codex app-server initialized notify failed: %w", err)
	}
	return client, nil
}

func (client *Client) Call(ctx context.Context, method string, params any) (json.RawMessage, error) {
	client.touch()
	reqID := client.nextID.Add(1)
	respCh := make(chan rpcResult, 1)

	client.pendingMu.Lock()
	select {
	case <-client.closedCh:
		client.pendingMu.Unlock()
		return nil, errors.New("codex app-server client closed")
	default:
		client.pending[reqID] = respCh
	}
	client.pendingMu.Unlock()

	payload := map[string]any{
		"id":     reqID,
		"method": method,
	}
	if params != nil {
		payload["params"] = params
	}
	if err := client.writeJSON(payload); err != nil {
		client.pendingMu.Lock()
		delete(client.pending, reqID)
		client.pendingMu.Unlock()
		return nil, err
	}

	select {
	case res := <-respCh:
		client.touch()
		return res.result, res.err
	case <-ctx.Done():
		client.pendingMu.Lock()
		delete(client.pending, reqID)
		client.pendingMu.Unlock()
		return nil, ctx.Err()
	case <-client.closedCh:
		return nil, errors.New("codex app-server exited while awaiting response")
	}
}

func (client *Client) Notify(method string, params any) error {
	client.touch()
	payload := map[string]any{
		"method": method,
	}
	if params != nil {
		payload["params"] = params
	}
	return client.writeJSON(payload)
}

func (client *Client) RespondToServerRequest(requestID json.RawMessage, result any, rpcErr *rpcError) error {
	client.touch()
	payload := map[string]any{
		"id": requestID,
	}
	if rpcErr != nil {
		payload["error"] = rpcErr
	} else {
		payload["result"] = result
	}
	return client.writeJSON(payload)
}

func (client *Client) Events() *EventHub {
	return client.events
}

func (client *Client) IsClosed() bool {
	select {
	case <-client.closedCh:
		return true
	default:
		return false
	}
}

func (client *Client) LastUsed() time.Time {
	return time.Unix(0, client.lastUsed.Load())
}

func (client *Client) touch() {
	client.lastUsed.Store(time.Now().UnixNano())
}

func (client *Client) Close() error {
	client.closeOnce.Do(func() {
		pendingApprovals := client.events.DrainAllPendingApprovals()
		for _, approval := range pendingApprovals {
			_ = client.RespondToServerRequest(approval.RequestID, buildApprovalResponse(approval, "cancel", nil), nil)
		}
		close(client.closedCh)
		_ = client.stdin.Close()
		if client.guard != nil {
			_ = client.guard.Terminate(200 * time.Millisecond)
		}
		if client.cmd != nil {
			_ = client.cmd.Wait()
		}
		client.failAllPending(errors.New("codex app-server closed"))
	})
	return nil
}

func (client *Client) writeJSON(payload any) error {
	raw, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	raw = append(raw, '\n')
	client.writeMu.Lock()
	defer client.writeMu.Unlock()
	_, err = client.stdin.Write(raw)
	return err
}

func (client *Client) readLoop(stdout io.Reader) {
	reader := bufio.NewReaderSize(stdout, 128<<10)
	for {
		line, err := reader.ReadBytes('\n')
		if len(line) > 0 {
			trimmed := strings.TrimSpace(string(line))
			if trimmed != "" {
				client.handleInboundFrame([]byte(trimmed))
			}
		}
		if err != nil {
			break
		}
	}
	client.closeOnce.Do(func() {
		close(client.closedCh)
		if client.guard != nil {
			_ = client.guard.Close()
		}
		if client.cmd != nil {
			_ = client.cmd.Wait()
		}
		client.failAllPending(errors.New("codex app-server stream ended"))
	})
}

func (client *Client) handleInboundFrame(raw []byte) {
	var msg rpcInbound
	if err := json.Unmarshal(raw, &msg); err != nil {
		return
	}
	if msg.Method == "" && len(msg.ID) > 0 {
		var reqID int64
		if json.Unmarshal(msg.ID, &reqID) != nil {
			return
		}
		client.pendingMu.Lock()
		respCh, exists := client.pending[reqID]
		if exists {
			delete(client.pending, reqID)
		}
		client.pendingMu.Unlock()
		if !exists {
			return
		}
		if msg.Error != nil {
			respCh <- rpcResult{err: fmt.Errorf("codex rpc error (%d): %s", msg.Error.Code, msg.Error.Message)}
			return
		}
		respCh <- rpcResult{result: msg.Result}
		return
	}
	if msg.Method != "" && len(msg.ID) > 0 {
		client.handleServerRequest(msg.ID, msg.Method, msg.Params)
		return
	}
	if msg.Method != "" {
		client.events.HandleNotification(msg.Method, msg.Params)
	}
}

func (client *Client) handleServerRequest(requestID json.RawMessage, method string, params json.RawMessage) {
	client.touch()
	switch method {
	case "item/commandExecution/requestApproval",
		"item/fileChange/requestApproval",
		"item/permissions/requestApproval",
		"item/tool/requestUserInput":
		client.events.RegisterApproval(requestID, method, params)
	default:
		_ = client.RespondToServerRequest(requestID, nil, &rpcError{
			Code:    -32601,
			Message: "unsupported server request in codex plugin",
		})
	}
}

func (client *Client) failAllPending(err error) {
	client.pendingMu.Lock()
	defer client.pendingMu.Unlock()
	for reqID, respCh := range client.pending {
		respCh <- rpcResult{err: err}
		delete(client.pending, reqID)
	}
}

func (client *Client) ResolveApproval(threadID string, approvalID string, decision string, answers map[string]any) error {
	pending, exists := client.events.TakePendingApproval(threadID, approvalID)
	if !exists {
		return errors.New("pending approval not found or already resolved")
	}
	responsePayload := buildApprovalResponse(pending, decision, answers)
	if err := client.RespondToServerRequest(pending.RequestID, responsePayload, nil); err != nil {
		return err
	}
	client.events.RecordApprovalResolved(threadID, approvalID)
	return nil
}
