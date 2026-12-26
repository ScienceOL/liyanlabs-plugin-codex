package provider

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	codexplugin "github.com/scienceol/liyanlabs-plugin-codex"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/service"
)

const (
	maxFrameBytes      = 1 << 20
	maxInFlightCalls   = 32
	mcpVersion         = "2025-06-18"
	serverVersionLabel = "3.0.1"
)

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params"`
}

type Server struct {
	svc *service.Service
}

func NewServer(svc *service.Service) *Server {
	return &Server{svc: svc}
}

func (server *Server) Close() error {
	if server == nil || server.svc == nil {
		return nil
	}
	return server.svc.Close()
}

func (server *Server) Serve(ctx context.Context, input io.Reader, output io.Writer) error {
	if server == nil || server.svc == nil || ctx == nil || input == nil || output == nil {
		return ErrUnavailable
	}
	serveCtx, cancelServe := context.WithCancel(ctx)
	defer cancelServe()

	reader := bufio.NewReaderSize(input, maxFrameBytes+1)
	initialized := false
	ready := false
	sem := make(chan struct{}, maxInFlightCalls)

	var writeMu sync.Mutex
	var writeErr error
	recordWriteError := func(err error) {
		if err == nil {
			return
		}
		writeMu.Lock()
		if writeErr == nil {
			writeErr = err
		}
		writeMu.Unlock()
		cancelServe()
	}
	writeResponse := func(id json.RawMessage, result any) error {
		encoded, marshalErr := json.Marshal(struct {
			JSONRPC string          `json:"jsonrpc"`
			ID      json.RawMessage `json:"id"`
			Result  any             `json:"result"`
		}{
			JSONRPC: "2.0",
			ID:      id,
			Result:  result,
		})
		if marshalErr != nil || len(encoded) > maxFrameBytes || bytes.ContainsRune(encoded, '\n') {
			return ErrUnavailable
		}
		encoded = append(encoded, '\n')
		writeMu.Lock()
		defer writeMu.Unlock()
		if writeErr != nil {
			return writeErr
		}
		written, err := output.Write(encoded)
		if err != nil {
			writeErr = err
			return err
		}
		if written != len(encoded) {
			writeErr = io.ErrShortWrite
			return io.ErrShortWrite
		}
		return nil
	}

	var inFlightMu sync.Mutex
	inFlight := map[string]context.CancelFunc{}
	registerInFlight := func(key string, cancel context.CancelFunc) bool {
		inFlightMu.Lock()
		defer inFlightMu.Unlock()
		if _, exists := inFlight[key]; exists {
			return false
		}
		inFlight[key] = cancel
		return true
	}
	finishInFlight := func(key string, cancel context.CancelFunc) {
		inFlightMu.Lock()
		delete(inFlight, key)
		inFlightMu.Unlock()
		cancel()
	}
	cancelInFlight := func(key string) {
		inFlightMu.Lock()
		cancel := inFlight[key]
		inFlightMu.Unlock()
		if cancel != nil {
			cancel()
		}
	}

	var wg sync.WaitGroup
	waitAndDrain := func(returnErr error) error {
		if returnErr != nil {
			cancelServe()
		}
		wg.Wait()
		writeMu.Lock()
		recorded := writeErr
		writeMu.Unlock()
		if returnErr != nil {
			return returnErr
		}
		return recorded
	}

	for {
		frame, readErr := reader.ReadSlice('\n')
		if len(frame) > maxFrameBytes || errors.Is(readErr, bufio.ErrBufferFull) || (readErr != nil && !errors.Is(readErr, io.EOF)) {
			return waitAndDrain(ErrUnavailable)
		}
		trimmed := append([]byte(nil), bytes.TrimSpace(frame)...)
		if len(trimmed) == 0 {
			if errors.Is(readErr, io.EOF) {
				return waitAndDrain(nil)
			}
			return waitAndDrain(ErrUnavailable)
		}
		if serveCtx.Err() != nil {
			return waitAndDrain(serveCtx.Err())
		}
		var req rpcRequest
		if strictJSON(trimmed, &req) != nil || req.JSONRPC != "2.0" {
			return waitAndDrain(ErrUnavailable)
		}
		if len(req.ID) == 0 {
			if err := handleNotification(req, initialized, &ready, cancelInFlight); err != nil {
				return waitAndDrain(err)
			}
		} else {
			reqKey, validID := requestIDKey(req.ID)
			if !validID {
				return waitAndDrain(ErrUnavailable)
			}
			if req.Method == "tools/call" {
				if !ready {
					return waitAndDrain(ErrUnavailable)
				}
				select {
				case sem <- struct{}{}:
				case <-serveCtx.Done():
					return waitAndDrain(serveCtx.Err())
				}
				callCtx, callCancel := context.WithCancel(serveCtx)
				if !registerInFlight(reqKey, callCancel) {
					callCancel()
					<-sem
					return waitAndDrain(ErrUnavailable)
				}
				reqID := append(json.RawMessage(nil), req.ID...)
				reqParams := append(json.RawMessage(nil), req.Params...)
				wg.Add(1)
				go func() {
					defer wg.Done()
					defer func() { <-sem }()
					defer finishInFlight(reqKey, callCancel)
					result := server.callTool(callCtx, reqParams)
					if err := writeResponse(reqID, result); err != nil {
						recordWriteError(err)
					}
				}()
			} else {
				result, handleErr := server.handleControlRequest(req, &initialized, ready)
				if handleErr != nil {
					return waitAndDrain(handleErr)
				}
				if err := writeResponse(req.ID, result); err != nil {
					return waitAndDrain(err)
				}
			}
		}
		if errors.Is(readErr, io.EOF) {
			return waitAndDrain(nil)
		}
	}
}

func handleNotification(req rpcRequest, initialized bool, ready *bool, cancelInFlight func(string)) error {
	switch req.Method {
	case "notifications/initialized":
		if !initialized || *ready {
			return ErrUnavailable
		}
		if len(bytes.TrimSpace(req.Params)) > 0 {
			var emptyParams struct{}
			if strictJSON(req.Params, &emptyParams) != nil {
				return ErrUnavailable
			}
		}
		*ready = true
		return nil
	case "notifications/liyanlabs/cancel", "notifications/cancelled":
		if !*ready {
			return ErrUnavailable
		}
		if len(bytes.TrimSpace(req.Params)) == 0 {
			return nil
		}
		if uniqueJSON(bytes.TrimSpace(req.Params)) != nil {
			return ErrUnavailable
		}
		var params struct {
			RequestID json.RawMessage `json:"requestId"`
		}
		if json.Unmarshal(req.Params, &params) != nil {
			return ErrUnavailable
		}
		if key, ok := requestIDKey(params.RequestID); ok {
			cancelInFlight(key)
		}
		return nil
	default:
		if !*ready {
			return ErrUnavailable
		}
		return nil
	}
}

func (server *Server) handleControlRequest(req rpcRequest, initialized *bool, ready bool) (any, error) {
	switch req.Method {
	case "initialize":
		if *initialized {
			return nil, ErrUnavailable
		}
		var params struct {
			ProtocolVersion string                     `json:"protocolVersion"`
			Capabilities    map[string]json.RawMessage `json:"capabilities"`
			ClientInfo      struct {
				Name    string `json:"name"`
				Version string `json:"version"`
			} `json:"clientInfo"`
		}
		if strictJSON(req.Params, &params) != nil ||
			params.ProtocolVersion != mcpVersion ||
			params.Capabilities == nil ||
			params.ClientInfo.Name != "liyanlabs-runner" ||
			params.ClientInfo.Version == "" {
			return nil, ErrUnavailable
		}
		*initialized = true
		return map[string]any{
			"protocolVersion": mcpVersion,
			"capabilities":    map[string]any{"tools": map[string]bool{"listChanged": false}},
			"serverInfo":      map[string]string{"name": "liyanlabs-codex", "version": serverVersionLabel},
		}, nil
	case "ping":
		if !ready {
			return nil, ErrUnavailable
		}
		return map[string]any{}, nil
	case "tools/list":
		if !ready {
			return nil, ErrUnavailable
		}
		if len(bytes.TrimSpace(req.Params)) > 0 {
			var emptyParams struct{}
			if strictJSON(req.Params, &emptyParams) != nil {
				return nil, ErrUnavailable
			}
		}
		return listCatalogTools()
	default:
		return nil, ErrUnavailable
	}
}

type liyanLabsActor struct {
	UserID  string `json:"user_id"`
	TeamID  string `json:"team_id,omitempty"`
	ShareID string `json:"share_id,omitempty"`
	Role    string `json:"role,omitempty"`
	IsOwner *bool  `json:"is_owner,omitempty"`
}

type liyanLabsLaunchAuthorization struct {
	Origin         string `json:"origin,omitempty"`
	Token          string `json:"token,omitempty"`
	IdempotencyKey string `json:"idempotencyKey,omitempty"`
}

type liyanLabsWorkspace struct {
	SourceID string `json:"sourceId,omitempty"`
	DeviceID string `json:"deviceId,omitempty"`
	Workdir  string `json:"workdir,omitempty"`
}

type liyanLabsInvocationMeta struct {
	SessionID           string                        `json:"sessionId,omitempty"`
	ExpiresAt           int64                         `json:"expiresAt,omitempty"`
	Workspace           *liyanLabsWorkspace           `json:"workspace,omitempty"`
	Actor               *liyanLabsActor               `json:"actor,omitempty"`
	LaunchAuthorization *liyanLabsLaunchAuthorization `json:"launchAuthorization,omitempty"`
}

type toolCallParams struct {
	Name      string                     `json:"name"`
	Arguments json.RawMessage            `json:"arguments"`
	Meta      map[string]json.RawMessage `json:"_meta,omitempty"`
}

func (server *Server) callTool(ctx context.Context, rawParams json.RawMessage) map[string]any {
	var call toolCallParams
	if strictJSON(rawParams, &call) != nil || strings.TrimSpace(call.Name) == "" {
		return toolErrorResult("Invalid Codex tool invocation payload.")
	}
	var invocation *liyanLabsInvocationMeta
	if rawLiyanLabs, ok := call.Meta["liyanlabs"]; ok && len(bytes.TrimSpace(rawLiyanLabs)) > 0 && !bytes.Equal(bytes.TrimSpace(rawLiyanLabs), []byte("null")) {
		var parsed liyanLabsInvocationMeta
		if json.Unmarshal(rawLiyanLabs, &parsed) != nil {
			return toolErrorResult("Invalid Codex tool invocation metadata.")
		}
		invocation = &parsed
	}
	callCtx := service.CallContext{}
	execCtx := ctx
	var cancel context.CancelFunc
	if invocation != nil {
		if invocation.ExpiresAt > 0 {
			if invocation.ExpiresAt <= time.Now().Unix() {
				return toolErrorResult("Codex tool invocation expired before execution.")
			}
			execCtx, cancel = context.WithDeadline(ctx, time.Unix(invocation.ExpiresAt, 0))
		}
		if invocation.Workspace != nil && strings.TrimSpace(invocation.Workspace.Workdir) != "" {
			workdir := filepath.Clean(invocation.Workspace.Workdir)
			if filepath.IsAbs(workdir) {
				callCtx.WorkspaceWorkdir = workdir
			}
		}
	}
	if cancel == nil {
		execCtx, cancel = context.WithTimeout(ctx, 25*time.Second)
	}
	defer cancel()

	result, err := server.svc.Dispatch(execCtx, call.Name, call.Arguments, callCtx)
	if err != nil {
		return toolErrorResult(err.Error())
	}
	return map[string]any{
		"content":           []any{},
		"structuredContent": result,
		"isError":           false,
	}
}

func listCatalogTools() (map[string]any, error) {
	type toolDescription struct {
		Name        string          `json:"name"`
		Description string          `json:"description"`
		InputSchema json.RawMessage `json:"inputSchema"`
	}
	var catalog struct {
		Schema string `json:"schema"`
		Tools  []struct {
			toolDescription
			ReadOnly    bool  `json:"readOnly"`
			Destructive *bool `json:"destructive,omitempty"`
			Idempotent  *bool `json:"idempotent,omitempty"`
		} `json:"tools"`
	}
	if err := json.Unmarshal(codexplugin.Tools(), &catalog); err != nil {
		return nil, ErrUnavailable
	}
	type mcpTool struct {
		toolDescription
		Annotations map[string]bool `json:"annotations"`
	}
	tools := make([]mcpTool, 0, len(catalog.Tools))
	for _, tool := range catalog.Tools {
		annotations := map[string]bool{"readOnlyHint": tool.ReadOnly}
		if tool.Destructive != nil {
			annotations["destructiveHint"] = *tool.Destructive
		}
		if tool.Idempotent != nil {
			annotations["idempotentHint"] = *tool.Idempotent
		}
		tools = append(tools, mcpTool{
			toolDescription: tool.toolDescription,
			Annotations:     annotations,
		})
	}
	return map[string]any{"tools": tools}, nil
}

func toolErrorResult(message string) map[string]any {
	cleaned := sanitizeErrorText(message)
	if cleaned == "" {
		cleaned = "Codex tool execution failed."
	}
	return map[string]any{
		"content": []map[string]string{
			{"type": "text", "text": cleaned},
		},
		"isError": true,
	}
}

func sanitizeErrorText(message string) string {
	replaced := strings.Map(func(ch rune) rune {
		if ch == 0 || (ch < 32 && ch != '\t') || ch == 127 {
			return ' '
		}
		return ch
	}, strings.TrimSpace(message))
	if len(replaced) > 1024 {
		return replaced[:1024]
	}
	return replaced
}

func requestIDKey(raw json.RawMessage) (string, bool) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return "", false
	}
	if trimmed[0] == '"' {
		var idStr string
		if json.Unmarshal(trimmed, &idStr) == nil && idStr != "" && len(idStr) <= 256 {
			return "s:" + idStr, true
		}
		return "", false
	}
	var idInt int64
	if json.Unmarshal(trimmed, &idInt) == nil {
		return "n:" + strconv.FormatInt(idInt, 10), true
	}
	return "", false
}
