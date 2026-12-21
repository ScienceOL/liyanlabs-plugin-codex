package sessions

import (
	"context"
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

func AppendSessionIndexTitle(homeDir string, threadID string, title string) error {
	if strings.TrimSpace(homeDir) == "" || strings.TrimSpace(threadID) == "" {
		return nil
	}
	entry := struct {
		ID         string `json:"id"`
		ThreadName string `json:"thread_name"`
		UpdatedAt  string `json:"updated_at"`
	}{
		ID:         threadID,
		ThreadName: title,
		UpdatedAt:  time.Now().UTC().Format(time.RFC3339Nano),
	}
	lineBytes, err := json.Marshal(entry)
	if err != nil {
		return err
	}
	lineBytes = append(lineBytes, '\n')
	file, err := os.OpenFile(filepath.Join(homeDir, "session_index.jsonl"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	defer file.Close()
	_, err = file.Write(lineBytes)
	return err
}

func DeleteThreadArtifacts(ctx context.Context, homeDir string, threadID string, rolloutPath string) error {
	removedAny := false
	if rolloutPath != "" {
		if removeRolloutPair(rolloutPath) {
			removedAny = true
		}
	} else if found := findRolloutFileByThreadID(homeDir, threadID); found != "" {
		if removeRolloutPair(found) {
			removedAny = true
		}
	}
	if deleteRowFromDB(ctx, filepath.Join(homeDir, "state_5.sqlite"), "threads", "id", threadID) {
		removedAny = true
	}
	_ = deleteRowFromDB(ctx, filepath.Join(homeDir, "sqlite", "codex.db"), "threads", "id", threadID)
	_ = deleteRowFromDB(ctx, filepath.Join(homeDir, "sqlite", "codex.db"), "conversations", "id", threadID)
	if !removedAny {
		return ErrThreadNotFound
	}
	return nil
}

func UpdateLocalArchiveFlag(ctx context.Context, homeDir string, threadID string, archived bool) error {
	dbPath := filepath.Join(homeDir, "state_5.sqlite")
	if _, err := os.Stat(dbPath); err != nil {
		return err
	}
	db, err := sql.Open("sqlite", sqliteReadWriteDSN(dbPath))
	if err != nil {
		return err
	}
	defer db.Close()
	archivedVal := 0
	if archived {
		archivedVal = 1
	}
	_, err = db.ExecContext(ctx, "UPDATE threads SET archived = ?, updated_at = ? WHERE id = ?", archivedVal, time.Now().Unix(), threadID)
	return err
}

func removeRolloutPair(rolloutPath string) bool {
	removed := false
	base := strings.TrimSuffix(rolloutPath, ".zst")
	for _, candidate := range []string{rolloutPath, base, base + ".zst"} {
		if candidate == "" {
			continue
		}
		if err := os.Remove(candidate); err == nil {
			removed = true
		}
	}
	return removed
}

func deleteRowFromDB(ctx context.Context, dbPath string, tableName string, colName string, rowID string) bool {
	if _, err := os.Stat(dbPath); err != nil {
		return false
	}
	db, err := sql.Open("sqlite", sqliteReadWriteDSN(dbPath))
	if err != nil {
		return false
	}
	defer db.Close()
	res, err := db.ExecContext(ctx, "DELETE FROM "+tableName+" WHERE "+colName+" = ?", rowID)
	if err != nil {
		return false
	}
	affected, _ := res.RowsAffected()
	return affected > 0
}
