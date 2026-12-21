package sessions

import (
	"context"
	"database/sql"
	"os"
	"path/filepath"
	"testing"
	"time"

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
