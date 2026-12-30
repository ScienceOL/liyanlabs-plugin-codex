package sessions

import (
	"bufio"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

type ThreadSummary struct {
	ID              string
	Title           string
	Preview         string
	CWD             string
	Model           string
	ModelProvider   string
	ReasoningEffort string
	CreatedAt       string
	UpdatedAt       string
	UpdatedUnix     int64
	Archived        bool
	TokensUsed      int64
	Source          string
	Status          string
	ActiveExternal  bool
	ForkedFromID    string
	RolloutPath     string
}

type ListFilter struct {
	Cursor        string
	Limit         int
	CWD           string
	Archived      *bool
	Search        string
	ModelProvider string
}

type ListResult struct {
	Threads    []ThreadSummary
	NextCursor string
	Workspaces []string
	Total      int
}

type threadCursor struct {
	UpdatedAt int64  `json:"u"`
	ID        string `json:"i"`
}

func OpenStateDBReadOnly(homeDir string) (*sql.DB, error) {
	dbPath := filepath.Join(homeDir, "state_5.sqlite")
	if _, err := os.Stat(dbPath); err != nil {
		return nil, err
	}
	dsn := sqliteReadOnlyDSN(dbPath)
	return sql.Open("sqlite", dsn)
}

func sqliteReadOnlyDSN(dbPath string) string {
	slashed := filepath.ToSlash(dbPath)
	if filepath.VolumeName(dbPath) != "" {
		return "file:/" + slashed + "?mode=ro&_pragma=busy_timeout(2000)"
	}
	return "file:" + url.PathEscape(slashed) + "?mode=ro&_pragma=busy_timeout(2000)"
}

func sqliteReadWriteDSN(dbPath string) string {
	slashed := filepath.ToSlash(dbPath)
	if filepath.VolumeName(dbPath) != "" {
		return "file:/" + slashed + "?_pragma=busy_timeout(2000)"
	}
	return "file:" + url.PathEscape(slashed) + "?_pragma=busy_timeout(2000)"
}

func (store *Store) ListThreads(ctx context.Context, homeDir string, filter ListFilter) (ListResult, error) {
	limit := filter.Limit
	if limit <= 0 {
		limit = 30
	}
	if limit > 100 {
		limit = 100
	}
	titleOverlay := readSessionIndexTitles(homeDir)
	db, err := OpenStateDBReadOnly(homeDir)
	if err != nil {
		return store.listThreadsFromRollouts(homeDir, filter, limit, titleOverlay)
	}
	defer db.Close()

	columns := readTableColumns(ctx, db, "threads")
	if !columns["id"] {
		return store.listThreadsFromRollouts(homeDir, filter, limit, titleOverlay)
	}

	workspaces := queryDistinctWorkspaces(ctx, db, columns)
	whereClauses := []string{"1=1"}
	queryArgs := []any{}

	if filter.Archived != nil && columns["archived"] {
		if *filter.Archived {
			whereClauses = append(whereClauses, "archived = 1")
		} else {
			whereClauses = append(whereClauses, "archived = 0")
		}
	}
	if trimmedProvider := strings.TrimSpace(filter.ModelProvider); trimmedProvider != "" && columns["model_provider"] {
		whereClauses = append(whereClauses, "model_provider = ?")
		queryArgs = append(queryArgs, trimmedProvider)
	}
	if trimmedCWD := NormalizeWorkspacePath(filter.CWD); trimmedCWD != "" && columns["cwd"] {
		whereClauses = append(whereClauses, "(cwd = ? OR cwd = ?)")
		queryArgs = append(queryArgs, trimmedCWD, `\\?\`+trimmedCWD)
	}
	if trimmedSearch := strings.TrimSpace(filter.Search); trimmedSearch != "" {
		likePattern := "%" + strings.ToLower(trimmedSearch) + "%"
		searchParts := []string{"LOWER(id) LIKE ?", "LOWER(title) LIKE ?", "LOWER(cwd) LIKE ?"}
		queryArgs = append(queryArgs, likePattern, likePattern, likePattern)
		if columns["first_user_message"] {
			searchParts = append(searchParts, "LOWER(first_user_message) LIKE ?")
			queryArgs = append(queryArgs, likePattern)
		}
		if columns["preview"] {
			searchParts = append(searchParts, "LOWER(preview) LIKE ?")
			queryArgs = append(queryArgs, likePattern)
		}
		if columns["name"] {
			searchParts = append(searchParts, "LOWER(COALESCE(name, '')) LIKE ?")
			queryArgs = append(queryArgs, likePattern)
		}
		whereClauses = append(whereClauses, "("+strings.Join(searchParts, " OR ")+")")
	}

	total := 0
	countQuery := "SELECT COUNT(*) FROM threads WHERE " + strings.Join(whereClauses, " AND ")
	_ = db.QueryRowContext(ctx, countQuery, queryArgs...).Scan(&total)

	pageClauses := append([]string{}, whereClauses...)
	pageArgs := append([]any{}, queryArgs...)
	if decodedCursor, ok := decodeThreadCursor(filter.Cursor); ok {
		pageClauses = append(pageClauses, "(updated_at < ? OR (updated_at = ? AND id < ?))")
		pageArgs = append(pageArgs, decodedCursor.UpdatedAt, decodedCursor.UpdatedAt, decodedCursor.ID)
	}
	pageArgs = append(pageArgs, limit+1)

	selectQuery := buildThreadSelect(columns) +
		" FROM threads WHERE " + strings.Join(pageClauses, " AND ") +
		" ORDER BY updated_at DESC, id DESC LIMIT ?"

	rows, err := db.QueryContext(ctx, selectQuery, pageArgs...)
	if err != nil {
		return store.listThreadsFromRollouts(homeDir, filter, limit, titleOverlay)
	}
	defer rows.Close()

	summaries := make([]ThreadSummary, 0, limit+1)
	for rows.Next() {
		summary, scanErr := scanThreadSummary(rows)
		if scanErr != nil {
			continue
		}
		store.enrichSummary(homeDir, &summary, titleOverlay)
		summaries = append(summaries, summary)
	}
	nextCursor := ""
	if len(summaries) > limit {
		summaries = summaries[:limit]
		lastRow := summaries[len(summaries)-1]
		nextCursor = encodeThreadCursor(threadCursor{UpdatedAt: lastRow.UpdatedUnix, ID: lastRow.ID})
	}
	return ListResult{
		Threads:    summaries,
		NextCursor: nextCursor,
		Workspaces: workspaces,
		Total:      total,
	}, nil
}

func (store *Store) LookupThread(ctx context.Context, homeDir string, threadID string) (ThreadSummary, error) {
	titleOverlay := readSessionIndexTitles(homeDir)
	if db, err := OpenStateDBReadOnly(homeDir); err == nil {
		defer db.Close()
		columns := readTableColumns(ctx, db, "threads")
		if columns["id"] {
			query := buildThreadSelect(columns) + " FROM threads WHERE id = ? LIMIT 1"
			rows, queryErr := db.QueryContext(ctx, query, threadID)
			if queryErr == nil {
				defer rows.Close()
				if rows.Next() {
					summary, scanErr := scanThreadSummary(rows)
					if scanErr == nil {
						store.enrichSummary(homeDir, &summary, titleOverlay)
						return summary, nil
					}
				}
			}
		}
	}
	rolloutPath := findRolloutFileByThreadID(homeDir, threadID)
	if rolloutPath == "" {
		return ThreadSummary{}, os.ErrNotExist
	}
	meta := store.inspectRolloutMeta(rolloutPath)
	summary := ThreadSummary{
		ID:              threadID,
		Title:           firstNonBlank(titleOverlay[threadID], meta.Title, threadID),
		Preview:         meta.Preview,
		CWD:             NormalizeWorkspacePath(meta.CWD),
		Model:           meta.Model,
		ModelProvider:   meta.ModelProvider,
		ReasoningEffort: meta.ReasoningEffort,
		CreatedAt:       meta.CreatedAt,
		UpdatedAt:       meta.UpdatedAt,
		UpdatedUnix:     meta.UpdatedUnix,
		Archived:        strings.Contains(filepath.ToSlash(rolloutPath), "/archived_sessions/"),
		TokensUsed:      meta.TokensUsed,
		Source:          meta.Source,
		Status:          "idle",
		ActiveExternal:  meta.ActiveExternal,
		ForkedFromID:    meta.ForkedFromID,
		RolloutPath:     rolloutPath,
	}
	if summary.ActiveExternal {
		summary.Status = "external_active"
	}
	return summary, nil
}

func (store *Store) enrichSummary(homeDir string, summary *ThreadSummary, titleOverlay map[string]string) {
	summary.CWD = NormalizeWorkspacePath(summary.CWD)
	summary.RolloutPath = resolveRolloutPath(homeDir, summary.RolloutPath, summary.ID)
	if overlayTitle := strings.TrimSpace(titleOverlay[summary.ID]); overlayTitle != "" {
		summary.Title = overlayTitle
	}
	if summary.RolloutPath != "" {
		meta := store.inspectRolloutMeta(summary.RolloutPath)
		if summary.Model == "" {
			summary.Model = meta.Model
		}
		if summary.ModelProvider == "" {
			summary.ModelProvider = meta.ModelProvider
		}
		if summary.ReasoningEffort == "" {
			summary.ReasoningEffort = meta.ReasoningEffort
		}
		if summary.ForkedFromID == "" {
			summary.ForkedFromID = meta.ForkedFromID
		}
		if summary.Preview == "" {
			summary.Preview = meta.Preview
		}
		if summary.Title == "" {
			summary.Title = meta.Title
		}
		summary.ActiveExternal = meta.ActiveExternal
	}
	if summary.Title == "" {
		summary.Title = truncatePreview(summary.Preview, 80)
	}
	if summary.Title == "" {
		summary.Title = summary.ID
	}
	if summary.ActiveExternal {
		summary.Status = "external_active"
	} else {
		summary.Status = "idle"
	}
}

func buildThreadSelect(columns map[string]bool) string {
	colOrEmpty := func(name string) string {
		if columns[name] {
			return "COALESCE(" + name + ", '')"
		}
		return "''"
	}
	colOrZero := func(name string) string {
		if columns[name] {
			return "COALESCE(" + name + ", 0)"
		}
		return "0"
	}
	return "SELECT " + strings.Join([]string{
		"id",
		colOrEmpty("rollout_path"),
		colOrZero("created_at"),
		colOrZero("updated_at"),
		colOrEmpty("source"),
		colOrEmpty("model_provider"),
		colOrEmpty("cwd"),
		colOrEmpty("title"),
		colOrEmpty("name"),
		colOrEmpty("preview"),
		colOrEmpty("first_user_message"),
		colOrZero("archived"),
		colOrZero("tokens_used"),
		colOrEmpty("model"),
		colOrEmpty("reasoning_effort"),
	}, ", ")
}

func scanThreadSummary(rows *sql.Rows) (ThreadSummary, error) {
	var threadID string
	var rolloutPath string
	var createdUnix int64
	var updatedUnix int64
	var source string
	var modelProvider string
	var cwd string
	var title string
	var name string
	var preview string
	var firstUserMsg string
	var archivedInt int
	var tokensUsed int64
	var model string
	var reasoningEffort string
	err := rows.Scan(
		&threadID,
		&rolloutPath,
		&createdUnix,
		&updatedUnix,
		&source,
		&modelProvider,
		&cwd,
		&title,
		&name,
		&preview,
		&firstUserMsg,
		&archivedInt,
		&tokensUsed,
		&model,
		&reasoningEffort,
	)
	if err != nil {
		return ThreadSummary{}, err
	}
	cleanName := strings.TrimSpace(name)
	cleanTitle := normalizeUserMessageText(title)
	cleanFirstUser := normalizeUserMessageText(firstUserMsg)
	cleanPreview := normalizeUserMessageText(preview)
	resolvedTitle := firstNonBlank(cleanName, truncatePreview(cleanTitle, 80), truncatePreview(cleanFirstUser, 80), truncatePreview(cleanPreview, 80))
	resolvedPreview := firstNonBlank(cleanPreview, cleanFirstUser, cleanTitle, cleanName)
	return ThreadSummary{
		ID:              threadID,
		Title:           resolvedTitle,
		Preview:         truncatePreview(resolvedPreview, 240),
		CWD:             NormalizeWorkspacePath(cwd),
		Model:           strings.TrimSpace(model),
		ModelProvider:   strings.TrimSpace(modelProvider),
		ReasoningEffort: strings.TrimSpace(reasoningEffort),
		CreatedAt:       unixToISO(createdUnix),
		UpdatedAt:       unixToISO(updatedUnix),
		UpdatedUnix:     updatedUnix,
		Archived:        archivedInt != 0,
		TokensUsed:      tokensUsed,
		Source:          summarizeThreadSource(source),
		Status:          "idle",
		RolloutPath:     strings.TrimSpace(rolloutPath),
	}, nil
}

func readTableColumns(ctx context.Context, db *sql.DB, tableName string) map[string]bool {
	columns := map[string]bool{}
	rows, err := db.QueryContext(ctx, "PRAGMA table_info("+tableName+")")
	if err != nil {
		return columns
	}
	defer rows.Close()
	for rows.Next() {
		var cid int
		var colName string
		var colType string
		var notNull int
		var dfltValue any
		var primaryKey int
		if rows.Scan(&cid, &colName, &colType, &notNull, &dfltValue, &primaryKey) == nil {
			columns[colName] = true
		}
	}
	return columns
}

func queryDistinctWorkspaces(ctx context.Context, db *sql.DB, columns map[string]bool) []string {
	if !columns["cwd"] {
		return []string{}
	}
	rows, err := db.QueryContext(ctx, "SELECT DISTINCT cwd FROM threads WHERE cwd IS NOT NULL AND cwd != '' ORDER BY updated_at DESC LIMIT 64")
	if err != nil {
		return []string{}
	}
	defer rows.Close()
	seen := map[string]struct{}{}
	workspaces := make([]string, 0, 16)
	for rows.Next() {
		var rawCWD string
		if rows.Scan(&rawCWD) != nil {
			continue
		}
		normalized := NormalizeWorkspacePath(rawCWD)
		if normalized == "" {
			continue
		}
		if _, exists := seen[normalized]; exists {
			continue
		}
		seen[normalized] = struct{}{}
		workspaces = append(workspaces, normalized)
	}
	return workspaces
}

func readSessionIndexTitles(homeDir string) map[string]string {
	titles := map[string]string{}
	file, err := os.Open(filepath.Join(homeDir, "session_index.jsonl"))
	if err != nil {
		return titles
	}
	defer file.Close()
	scanner := bufio.NewScanner(file)
	scanner.Buffer(make([]byte, 0, 64<<10), 2<<20)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		var entry struct {
			ID         string `json:"id"`
			ThreadName string `json:"thread_name"`
			Name       string `json:"name"`
		}
		if json.Unmarshal([]byte(line), &entry) != nil || entry.ID == "" {
			continue
		}
		title := strings.TrimSpace(entry.ThreadName)
		if title == "" {
			title = strings.TrimSpace(entry.Name)
		}
		if title != "" {
			titles[entry.ID] = title
		}
	}
	return titles
}

func (store *Store) listThreadsFromRollouts(
	homeDir string,
	filter ListFilter,
	limit int,
	titleOverlay map[string]string,
) (ListResult, error) {
	rolloutFiles := discoverRolloutFiles(homeDir)
	all := make([]ThreadSummary, 0, len(rolloutFiles))
	workspaceSet := map[string]struct{}{}
	lowerSearch := strings.ToLower(strings.TrimSpace(filter.Search))
	normFilterCWD := NormalizeWorkspacePath(filter.CWD)
	filterProvider := strings.TrimSpace(filter.ModelProvider)

	for _, filePath := range rolloutFiles {
		meta := store.inspectRolloutMeta(filePath)
		threadID := meta.ThreadID
		if threadID == "" {
			threadID = extractThreadIDFromFilename(filePath)
		}
		if threadID == "" {
			continue
		}
		archived := strings.Contains(filepath.ToSlash(filePath), "/archived_sessions/")
		cwd := NormalizeWorkspacePath(meta.CWD)
		if cwd != "" {
			workspaceSet[cwd] = struct{}{}
		}
		if filter.Archived != nil && archived != *filter.Archived {
			continue
		}
		if normFilterCWD != "" && cwd != normFilterCWD {
			continue
		}
		if filterProvider != "" && meta.ModelProvider != filterProvider {
			continue
		}
		title := firstNonBlank(titleOverlay[threadID], meta.Title, truncatePreview(meta.Preview, 80), threadID)
		if lowerSearch != "" {
			haystack := strings.ToLower(threadID + " " + title + " " + meta.Preview + " " + cwd)
			if !strings.Contains(haystack, lowerSearch) {
				continue
			}
		}
		status := "idle"
		if meta.ActiveExternal {
			status = "external_active"
		}
		all = append(all, ThreadSummary{
			ID:              threadID,
			Title:           title,
			Preview:         truncatePreview(meta.Preview, 240),
			CWD:             cwd,
			Model:           meta.Model,
			ModelProvider:   meta.ModelProvider,
			ReasoningEffort: meta.ReasoningEffort,
			CreatedAt:       meta.CreatedAt,
			UpdatedAt:       meta.UpdatedAt,
			UpdatedUnix:     meta.UpdatedUnix,
			Archived:        archived,
			TokensUsed:      meta.TokensUsed,
			Source:          meta.Source,
			Status:          status,
			ActiveExternal:  meta.ActiveExternal,
			ForkedFromID:    meta.ForkedFromID,
			RolloutPath:     filePath,
		})
	}
	sort.Slice(all, func(leftIdx int, rightIdx int) bool {
		if all[leftIdx].UpdatedUnix != all[rightIdx].UpdatedUnix {
			return all[leftIdx].UpdatedUnix > all[rightIdx].UpdatedUnix
		}
		return all[leftIdx].ID > all[rightIdx].ID
	})
	total := len(all)
	startIdx := 0
	if decoded, ok := decodeThreadCursor(filter.Cursor); ok {
		for idx, item := range all {
			if item.UpdatedUnix < decoded.UpdatedAt || (item.UpdatedUnix == decoded.UpdatedAt && item.ID < decoded.ID) {
				startIdx = idx
				break
			}
			startIdx = len(all)
		}
	}
	page := all[startIdx:]
	nextCursor := ""
	if len(page) > limit {
		page = page[:limit]
		last := page[len(page)-1]
		nextCursor = encodeThreadCursor(threadCursor{UpdatedAt: last.UpdatedUnix, ID: last.ID})
	}
	workspaces := make([]string, 0, len(workspaceSet))
	for workspace := range workspaceSet {
		workspaces = append(workspaces, workspace)
	}
	sort.Strings(workspaces)
	return ListResult{
		Threads:    page,
		NextCursor: nextCursor,
		Workspaces: workspaces,
		Total:      total,
	}, nil
}

func NormalizeWorkspacePath(rawPath string) string {
	trimmed := strings.TrimSpace(rawPath)
	if trimmed == "" {
		return ""
	}
	trimmed = strings.TrimPrefix(trimmed, `\\?\`)
	return filepath.Clean(trimmed)
}

func summarizeThreadSource(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if strings.HasPrefix(trimmed, "{") {
		var parsed map[string]any
		if json.Unmarshal([]byte(trimmed), &parsed) == nil {
			for key := range parsed {
				return key
			}
		}
	}
	return trimmed
}

func encodeThreadCursor(cursor threadCursor) string {
	raw, _ := json.Marshal(cursor)
	return base64.RawURLEncoding.EncodeToString(raw)
}

func decodeThreadCursor(encoded string) (threadCursor, bool) {
	trimmed := strings.TrimSpace(encoded)
	if trimmed == "" {
		return threadCursor{}, false
	}
	raw, err := base64.RawURLEncoding.DecodeString(trimmed)
	if err != nil {
		return threadCursor{}, false
	}
	var parsed threadCursor
	if err := json.Unmarshal(raw, &parsed); err != nil || parsed.ID == "" {
		return threadCursor{}, false
	}
	return parsed, true
}

func unixToISO(unixSec int64) string {
	if unixSec <= 0 {
		return ""
	}
	if unixSec > 1_000_000_000_000 {
		return time.UnixMilli(unixSec).UTC().Format(time.RFC3339)
	}
	return time.Unix(unixSec, 0).UTC().Format(time.RFC3339)
}

func firstNonBlank(values ...string) string {
	for _, val := range values {
		if trimmed := strings.TrimSpace(val); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

func truncatePreview(text string, maxRunes int) string {
	cleaned := strings.Join(strings.Fields(strings.TrimSpace(text)), " ")
	if cleaned == "" {
		return ""
	}
	runes := []rune(cleaned)
	if len(runes) <= maxRunes {
		return cleaned
	}
	return string(runes[:maxRunes-1]) + "…"
}

var ErrThreadNotFound = errors.New("codex thread not found")
