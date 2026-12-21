package usage

import (
	"context"
	"database/sql"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"time"

	_ "modernc.org/sqlite"
)

type LocalStats struct {
	TotalThreads  int
	TotalTokens   int64
	ActiveThreads int
}

type DailyBucket struct {
	StartDate string
	Tokens    int64
}

type ProfileUsage struct {
	LifetimeTokens    *int64
	PeakDailyTokens   *int64
	CurrentStreakDays *int
	LongestStreakDays *int
	DailyBuckets      []DailyBucket
}

func ReadLocalStats(ctx context.Context, homeDir string) (LocalStats, *ProfileUsage) {
	stats := LocalStats{}
	dbPath := filepath.Join(homeDir, "state_5.sqlite")
	if _, err := os.Stat(dbPath); err != nil {
		return stats, nil
	}
	dsn := "file:" + url.PathEscape(filepath.ToSlash(dbPath)) + "?mode=ro&_pragma=busy_timeout(1500)"
	if filepath.VolumeName(dbPath) != "" {
		dsn = "file:/" + filepath.ToSlash(dbPath) + "?mode=ro&_pragma=busy_timeout(1500)"
	}
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return stats, nil
	}
	defer db.Close()

	row := db.QueryRowContext(ctx, `SELECT COUNT(*), COALESCE(SUM(tokens_used), 0), COALESCE(SUM(CASE WHEN archived = 0 THEN 1 ELSE 0 END), 0) FROM threads`)
	var totalThreads int
	var totalTokens int64
	var activeThreads int
	if err := row.Scan(&totalThreads, &totalTokens, &activeThreads); err != nil {
		return stats, nil
	}
	stats = LocalStats{
		TotalThreads:  totalThreads,
		TotalTokens:   totalTokens,
		ActiveThreads: activeThreads,
	}

	profile := computeLocalProfileUsage(ctx, db, totalTokens)
	return stats, profile
}

func computeLocalProfileUsage(ctx context.Context, db *sql.DB, totalTokens int64) *ProfileUsage {
	rows, err := db.QueryContext(ctx, `SELECT updated_at, tokens_used FROM threads WHERE tokens_used > 0`)
	if err != nil {
		return nil
	}
	defer rows.Close()

	dailyTotals := map[string]int64{}
	for rows.Next() {
		var updatedUnix int64
		var tokens int64
		if scanErr := rows.Scan(&updatedUnix, &tokens); scanErr != nil {
			continue
		}
		if updatedUnix <= 0 {
			continue
		}
		dayKey := time.Unix(updatedUnix, 0).UTC().Format("2006-01-02")
		dailyTotals[dayKey] += tokens
	}
	if len(dailyTotals) == 0 && totalTokens == 0 {
		return nil
	}
	days := make([]string, 0, len(dailyTotals))
	for dayKey := range dailyTotals {
		days = append(days, dayKey)
	}
	sort.Strings(days)

	peak := int64(0)
	buckets := make([]DailyBucket, 0, len(days))
	for _, dayKey := range days {
		tokens := dailyTotals[dayKey]
		if tokens > peak {
			peak = tokens
		}
		buckets = append(buckets, DailyBucket{StartDate: dayKey, Tokens: tokens})
	}
	if len(buckets) > 30 {
		buckets = buckets[len(buckets)-30:]
	}
	currentStreak, longestStreak := computeStreaks(days)
	lifetime := totalTokens
	return &ProfileUsage{
		LifetimeTokens:    &lifetime,
		PeakDailyTokens:   &peak,
		CurrentStreakDays: &currentStreak,
		LongestStreakDays: &longestStreak,
		DailyBuckets:      buckets,
	}
}

func computeStreaks(sortedDays []string) (int, int) {
	if len(sortedDays) == 0 {
		return 0, 0
	}
	longest := 1
	run := 1
	prevTime, _ := time.Parse("2006-01-02", sortedDays[0])
	for idx := 1; idx < len(sortedDays); idx++ {
		nextTime, err := time.Parse("2006-01-02", sortedDays[idx])
		if err != nil {
			continue
		}
		if int(nextTime.Sub(prevTime).Hours()/24) == 1 {
			run++
		} else {
			run = 1
		}
		if run > longest {
			longest = run
		}
		prevTime = nextTime
	}
	today := time.Now().UTC().Format("2006-01-02")
	yesterday := time.Now().UTC().AddDate(0, 0, -1).Format("2006-01-02")
	lastDay := sortedDays[len(sortedDays)-1]
	current := 0
	if lastDay == today || lastDay == yesterday {
		current = run
	}
	return current, longest
}
