package provider

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"path/filepath"
	"strings"
	"time"

	codexplugin "github.com/scienceol/liyanlabs-plugin-codex"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/service"
)

const (
	maxFrameBytes = 1 << 20
	mcpVersion    = "2025-06-18"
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
	reader := bufio.NewReaderSize(input, maxFrameBytes+1)
	initialized := false
	ready := false
	for {
		frame, readErr := reader.ReadSlice('\n')
		if len(frame) > maxFrameBytes || errors.Is(readErr, bufio.ErrBufferFull) || (readErr != nil && !errors.Is(readErr, io.EOF)) {
			return ErrUnavailable
		}
		trimmed := bytes.TrimSpace(frame)
		if len(trimmed) == 0 {
			if errors.Is(readErr, io.EOF) {
				return nil
			}
			return ErrUnavailable
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
		var req rpcRequest
		if strictJSON(trimmed, &req) != nil || req.JSONRPC != "2.0" {
			return ErrUnavailable
		}
		if len(req.ID) == 0 {
			var emptyParams struct{}
			if !initialized || ready || req.Method != "notifications/initialized" || strictJSON(req.Params, &emptyParams) != nil {
				return ErrUnavailable
			}
			ready = true
		} else {
			if !isValidRequestID(req.ID) {
				return ErrUnavailable
			}
			result, handleErr := server.handleRequest(ctx, req, &initialized, ready)
			if handleErr != nil {
				return handleErr
			}
			encoded, marshalErr := json.Marshal(struct {
				JSONRPC string          `json:"jsonrpc"`
				ID      json.RawMessage `json:"id"`
				Result  any             `json:"result"`
			}{
				JSONRPC: "2.0",
				ID:      req.ID,
				Result:  result,
			})
			if marshalErr != nil || len(encoded) > maxFrameBytes || bytes.ContainsRune(encoded, '\n') {
				return ErrUnavailable
			}
			encoded = append(encoded, '\n')
			written, writeErr := output.Write(encoded)
			if writeErr != nil {
				return writeErr
			}
			if written != len(encoded) {
				return io.ErrShortWrite
			}
		}
		if errors.Is(readErr, io.EOF) {
			return nil
		}
	}
}

func (server *Server) handleRequest(ctx context.Context, req rpcRequest, initialized *bool, ready bool) (any, error) {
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
			"serverInfo":      map[string]string{"name": "liyanlabs-codex", "version": "3.0.0"},
		}, nil
	case "ping":
		if !ready {
			return nil, ErrUnavailable
		}
		return map[string]any{}, nil
	case "tools/list":
		var emptyParams struct{}
		if !ready || strictJSON(req.Params, &emptyParams) != nil {
			return nil, ErrUnavailable
		}
		return listCatalogTools()
	case "tools/call":
		if !ready {
			return nil, ErrUnavailable
		}
		return server.callTool(ctx, req.Params), nil
	default:
		return nil, ErrUnavailable
	}
}

type toolCallParams struct {
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments"`
	Meta      *struct {
		LiyanLabs *struct {
			SessionID string `json:"sessionId,omitempty"`
			ExpiresAt int64  `json:"expiresAt,omitempty"`
			Workspace *struct {
				SourceID string `json:"sourceId,omitempty"`
				DeviceID string `json:"deviceId,omitempty"`
				Workdir  string `json:"workdir,omitempty"`
			} `json:"workspace,omitempty"`
		} `json:"liyanlabs,omitempty"`
	} `json:"_meta,omitempty"`
}

func (server *Server) callTool(ctx context.Context, rawParams json.RawMessage) map[string]any {
	var call toolCallParams
	if strictJSON(rawParams, &call) != nil || strings.TrimSpace(call.Name) == "" {
		return toolErrorResult("Invalid Codex tool invocation payload.")
	}
	callCtx := service.CallContext{}
	execCtx := ctx
	var cancel context.CancelFunc
	if call.Meta != nil && call.Meta.LiyanLabs != nil {
		invocation := call.Meta.LiyanLabs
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

func isValidRequestID(raw json.RawMessage) bool {
	if len(raw) == 0 || bytes.Equal(raw, []byte("null")) {
		return false
	}
	if raw[0] == '"' {
		var idStr string
		return json.Unmarshal(raw, &idStr) == nil && idStr != "" && len(idStr) <= 128
	}
	var idInt int64
	return json.Unmarshal(raw, &idInt) == nil
}
