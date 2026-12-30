package sessions

import (
	"context"
	"database/sql"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/klauspost/compress/zstd"
	_ "modernc.org/sqlite"
)

func createFixtureStateDB(tester *testing.T, homeDir string, rows []struct {
	id          string
	rolloutPath string
	updatedAt   int64
	cwd         string
	title       string
	provider    string
	archived    int
	tokensUsed  int64
}) {
	tester.Helper()
	dbPath := filepath.Join(homeDir, "state_5.sqlite")
	db, err := sql.Open("sqlite", sqliteReadWriteDSN(dbPath))
	if err != nil {
		tester.Fatalf("open sqlite: %v", err)
	}
	defer db.Close()
	ddl := `CREATE TABLE threads (
		id TEXT PRIMARY KEY,
		rollout_path TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL,
		source TEXT NOT NULL,
		model_provider TEXT NOT NULL,
		cwd TEXT NOT NULL,
		title TEXT NOT NULL,
		archived INTEGER NOT NULL DEFAULT 0,
		tokens_used INTEGER NOT NULL DEFAULT 0,
		first_user_message TEXT NOT NULL DEFAULT '',
		model TEXT,
		reasoning_effort TEXT
	);`
	if _, err := db.Exec(ddl); err != nil {
		tester.Fatalf("create table: %v", err)
	}
	for _, row := range rows {
		_, err := db.Exec(
			`INSERT INTO threads (id, rollout_path, created_at, updated_at, source, model_provider, cwd, title, archived, tokens_used, first_user_message, model, reasoning_effort)
			 VALUES (?, ?, ?, ?, 'cli', ?, ?, ?, ?, ?, ?, 'gpt-5.4', 'high')`,
			row.id, row.rolloutPath, row.updatedAt-60, row.updatedAt, row.provider, row.cwd, row.title, row.archived, row.tokensUsed, row.title,
		)
		if err != nil {
			tester.Fatalf("insert row: %v", err)
		}
	}
}

func TestSQLiteListPaginationZstdRolloutAndDelete(tester *testing.T) {
	homeDir := tester.TempDir()
	sessDir := filepath.Join(homeDir, "sessions", "2026", "12", "21")
	if err := os.MkdirAll(sessDir, 0o755); err != nil {
		tester.Fatalf("mkdir sessions: %v", err)
	}

	rollout1 := filepath.Join(sessDir, "rollout-2026-12-21T10-00-00-thread-aaa.jsonl")
	rollout1Lines := `{"timestamp":"2026-12-21T10:00:00Z","type":"session_meta","payload":{"id":"thread-aaa","cwd":"/work/repo","model":"gpt-5.4","model_provider":"openai","forked_from_id":"thread-root"}}
{"timestamp":"2026-12-21T10:00:01Z","type":"event_msg","payload":{"type":"task_started","turn_id":"turn-1"}}
{"timestamp":"2026-12-21T10:00:02Z","type":"response_item","payload":{"type":"message","id":"m1","role":"user","content":[{"type":"input_text","text":"Fix the parser"}]}}
{"timestamp":"2026-12-21T10:00:03Z","type":"response_item","payload":{"type":"function_call","name":"exec_command","call_id":"c1","arguments":"{\"cmd\":\"go test ./...\"}"}}
{"timestamp":"2026-12-21T10:00:04Z","type":"response_item","payload":{"type":"function_call_output","call_id":"c1","output":"ok\nProcess exited with code 0"}}
{"timestamp":"2026-12-21T10:00:05Z","type":"response_item","payload":{"type":"message","id":"m2","role":"assistant","content":[{"type":"output_text","text":"All tests pass."}]}}
{"timestamp":"2026-12-21T10:00:06Z","type":"event_msg","payload":{"type":"token_count","info":{"last_token_usage":{"input_tokens":100,"cached_input_tokens":20,"output_tokens":50,"reasoning_output_tokens":10,"total_tokens":150}}}}
{"timestamp":"2026-12-21T10:00:07Z","type":"event_msg","payload":{"type":"task_complete"}}
`
	if err := os.WriteFile(rollout1, []byte(rollout1Lines), 0o600); err != nil {
		tester.Fatalf("write rollout1: %v", err)
	}

	rollout2Zst := filepath.Join(sessDir, "rollout-2026-12-21T10-05-00-thread-bbb.jsonl.zst")
	rollout2Lines := `{"timestamp":"2026-12-21T10:05:00Z","type":"session_meta","payload":{"id":"thread-bbb","cwd":"/work/repo","model":"gpt-5.4","model_provider":"magpie"}}
{"timestamp":"2026-12-21T10:05:01Z","type":"event_msg","payload":{"type":"task_started","turn_id":"turn-ext"}}
{"timestamp":"2026-12-21T10:05:02Z","type":"event_msg","payload":{"type":"user_message","message":"Still running externally"}}
`
	encoder, err := zstd.NewWriter(nil)
	if err != nil {
		tester.Fatalf("zstd writer: %v", err)
	}
	compressed := encoder.EncodeAll([]byte(rollout2Lines), nil)
	_ = encoder.Close()
	if err := os.WriteFile(rollout2Zst, compressed, 0o600); err != nil {
		tester.Fatalf("write rollout2.zst: %v", err)
	}

	nowUnix := time.Now().Unix()
	createFixtureStateDB(tester, homeDir, []struct {
		id          string
		rolloutPath string
		updatedAt   int64
		cwd         string
		title       string
		provider    string
		archived    int
		tokensUsed  int64
	}{
		{id: "thread-bbb", rolloutPath: rollout2Zst, updatedAt: nowUnix, cwd: "/work/repo", title: "Old Title", provider: "magpie", archived: 0, tokensUsed: 300},
		{id: "thread-aaa", rolloutPath: rollout1, updatedAt: nowUnix - 10, cwd: "/work/repo", title: "Fix parser", provider: "openai", archived: 0, tokensUsed: 150},
	})
	if err := AppendSessionIndexTitle(homeDir, "thread-bbb", "Renamed Overlay Title"); err != nil {
		tester.Fatalf("append session index: %v", err)
	}

	store := NewStore()
	page1, err := store.ListThreads(context.Background(), homeDir, ListFilter{Limit: 1})
	if err != nil {
		tester.Fatalf("list page 1: %v", err)
	}
	if len(page1.Threads) != 1 || page1.Threads[0].ID != "thread-bbb" || page1.Threads[0].Title != "Renamed Overlay Title" || !page1.Threads[0].ActiveExternal || page1.Threads[0].Status != "external_active" || page1.NextCursor == "" {
		tester.Fatalf("unexpected page1: %+v", page1)
	}
	page2, err := store.ListThreads(context.Background(), homeDir, ListFilter{Limit: 1, Cursor: page1.NextCursor})
	if err != nil {
		tester.Fatalf("list page 2: %v", err)
	}
	if len(page2.Threads) != 1 || page2.Threads[0].ID != "thread-aaa" || page2.Threads[0].ForkedFromID != "thread-root" || page2.NextCursor != "" {
		tester.Fatalf("unexpected page2: %+v", page2)
	}

	turns, totalTurns, hasMore, err := store.ReadTurns(rollout1, 0, 10)
	if err != nil || totalTurns != 1 || hasMore || len(turns) != 1 {
		tester.Fatalf("unexpected turns: len=%d total=%d hasMore=%v err=%v", len(turns), totalTurns, hasMore, err)
	}
	if len(turns[0].Items) != 3 || turns[0].Items[1].Type != "command" || turns[0].Items[1].ExitCode == nil || *turns[0].Items[1].ExitCode != 0 || turns[0].Usage == nil || turns[0].Usage.TotalTokens != 150 {
		tester.Fatalf("unexpected parsed turn items/usage: %+v", turns[0])
	}

	if err := DeleteThreadArtifacts(context.Background(), homeDir, "thread-aaa", rollout1); err != nil {
		tester.Fatalf("delete thread: %v", err)
	}
	if _, statErr := os.Stat(rollout1); !os.IsNotExist(statErr) {
		tester.Fatalf("expected rollout1 removed")
	}
}


func TestReadTurnsTailPaginationCacheUTF8DedupeAndUnwrap(tester *testing.T) {
	homeDir := tester.TempDir()
	rolloutPath := filepath.Join(homeDir, "rollout-tail.jsonl")

	var lines []byte
	appendLine := func(line string) {
		lines = append(lines, line...)
		lines = append(lines, '\n')
	}

	appendLine(`{"timestamp":"2026-12-21T10:00:00Z","type":"session_meta","payload":{"id":"thr-long","cwd":"/work/repo","model":"gpt-5.4"}}`)
	// Turn 0: boilerplate + wrapped user message + interleaved duplicate event_msg/response_item + apply_patch + long CJK output
	appendLine(`{"timestamp":"2026-12-21T10:00:01Z","type":"event_msg","payload":{"type":"task_started","turn_id":"turn-0"}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:01Z","type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"# AGENTS.md instructions for /repo\n<INSTRUCTIONS>rules</INSTRUCTIONS>"}]}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:02Z","type":"response_item","payload":{"type":"message","id":"u0","role":"user","content":[{"type":"input_text","text":"# Files mentioned by the user:\n\n## shot.png: C:/tmp/shot.png\nImage attachment: true\n\n## My request:\n请优化历史对话显示\n\n<image name=[Image #1] path=\"C:\\tmp\\shot.png\"></image>"}]}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:02Z","type":"event_msg","payload":{"type":"agent_reasoning","text":"Checking layout"}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:03Z","type":"event_msg","payload":{"type":"user_message","message":"请优化历史对话显示"}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:04Z","type":"response_item","payload":{"type":"custom_tool_call","name":"apply_patch","call_id":"p1","input":"*** Begin Patch\n*** Update File: client/web/TurnItemView.tsx\n*** Add File: client/shared/markdown.ts\n+hello\n*** End Patch"}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:05Z","type":"event_msg","payload":{"type":"agent_message","message":"Turn 0 answer"}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:05Z","type":"response_item","payload":{"type":"reasoning","id":"r0","summary":[{"type":"summary_text","text":"Final check"}]}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:06Z","type":"response_item","payload":{"type":"message","id":"a0","role":"assistant","content":[{"type":"output_text","text":"Turn 0 answer"}]}}`)
	appendLine(`{"timestamp":"2026-12-21T10:00:07Z","type":"event_msg","payload":{"type":"task_complete"}}`)

	// Turns 1..24
	for idx := 1; idx < 25; idx++ {
		appendLine(`{"timestamp":"2026-12-21T10:01:00Z","type":"event_msg","payload":{"type":"task_started","turn_id":"turn-` + string(rune('a'+(idx%26))) + `-` + strconv.Itoa(idx) + `"}}`)
		appendLine(`{"timestamp":"2026-12-21T10:01:01Z","type":"event_msg","payload":{"type":"user_message","message":"Prompt ` + strconv.Itoa(idx) + `"}}`)
		appendLine(`{"timestamp":"2026-12-21T10:01:02Z","type":"event_msg","payload":{"type":"agent_message","message":"Answer ` + strconv.Itoa(idx) + `"}}`)
		appendLine(`{"timestamp":"2026-12-21T10:01:03Z","type":"event_msg","payload":{"type":"task_complete"}}`)
	}

	if err := os.WriteFile(rolloutPath, lines, 0o600); err != nil {
		tester.Fatalf("write rollout: %v", err)
	}

	store := NewStore()
	// Tail page 1: offset=0, limit=10 -> turns 15..24
	page1, total, hasMore, err := store.ReadTurns(rolloutPath, 0, 10)
	if err != nil {
		tester.Fatalf("page1: %v", err)
	}
	if total != 25 || !hasMore || len(page1) != 10 || page1[0].Index != 15 || page1[9].Index != 24 {
		tester.Fatalf("unexpected page1: len=%d total=%d hasMore=%v first=%d last=%d", len(page1), total, hasMore, page1[0].Index, page1[len(page1)-1].Index)
	}

	// Tail page 2 (hits turn cache): offset=10, limit=10 -> turns 5..14
	page2, total, hasMore, err := store.ReadTurns(rolloutPath, 10, 10)
	if err != nil {
		tester.Fatalf("page2: %v", err)
	}
	if total != 25 || !hasMore || len(page2) != 10 || page2[0].Index != 5 || page2[9].Index != 14 {
		tester.Fatalf("unexpected page2: len=%d total=%d hasMore=%v", len(page2), total, hasMore)
	}

	// Tail page 3: offset=20, limit=10 -> turns 0..4
	page3, total, hasMore, err := store.ReadTurns(rolloutPath, 20, 10)
	if err != nil {
		tester.Fatalf("page3: %v", err)
	}
	if total != 25 || hasMore || len(page3) != 5 || page3[0].Index != 0 || page3[4].Index != 4 {
		tester.Fatalf("unexpected page3: len=%d total=%d hasMore=%v", len(page3), total, hasMore)
	}

	// Verify turn 0 unwrapping, deduplication across interleaved items, and apply_patch path extraction.
	turn0 := page3[0]
	userCount := 0
	agentCount := 0
	filePathFound := ""
	for _, item := range turn0.Items {
		switch item.Type {
		case "user_message":
			userCount++
			if item.Text != "请优化历史对话显示" {
				tester.Fatalf("expected unwrapped user text, got %q", item.Text)
			}
		case "agent_message":
			agentCount++
		case "file_change":
			filePathFound = item.Path
		}
	}
	if userCount != 1 || agentCount != 1 {
		tester.Fatalf("expected deduplicated user/agent items, got user=%d agent=%d items=%+v", userCount, agentCount, turn0.Items)
	}
	if filePathFound != "client/web/TurnItemView.tsx (+1)" {
		tester.Fatalf("expected apply_patch path summary, got %q", filePathFound)
	}

	// Verify UTF-8 rune-safe boundString on multibyte CJK text.
	cjk := "你好世界测试字符串"
	bounded := boundString(cjk, 5)
	if !utf8.ValidString(bounded) {
		tester.Fatalf("boundString produced invalid UTF-8: %q", bounded)
	}
	if bounded != "你\n...[truncated]" {
		tester.Fatalf("unexpected rune-safe truncation: %q", bounded)
	}

	// Verify cache invalidates when rollout grows.
	appendLine(`{"timestamp":"2026-12-21T10:02:00Z","type":"event_msg","payload":{"type":"task_started","turn_id":"turn-25"}}`)
	appendLine(`{"timestamp":"2026-12-21T10:02:01Z","type":"event_msg","payload":{"type":"user_message","message":"Prompt 25"}}`)
	appendLine(`{"timestamp":"2026-12-21T10:02:02Z","type":"event_msg","payload":{"type":"agent_message","message":"Answer 25"}}`)
	appendLine(`{"timestamp":"2026-12-21T10:02:03Z","type":"event_msg","payload":{"type":"task_complete"}}`)
	if err := os.WriteFile(rolloutPath, lines, 0o600); err != nil {
		tester.Fatalf("rewrite rollout: %v", err)
	}
	latest, newTotal, _, err := store.ReadTurns(rolloutPath, 0, 5)
	if err != nil || newTotal != 26 || len(latest) != 5 || latest[4].Index != 25 {
		tester.Fatalf("expected cache invalidation on append, got total=%d len=%d err=%v", newTotal, len(latest), err)
	}
}

