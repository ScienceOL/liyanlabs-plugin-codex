//go:build !windows

package discovery

import "context"

type WSLHome struct {
	Distro string
	User   string
	Path   string
}

func DiscoverWSLHomes(ctx context.Context, env EnvSnapshot) []WSLHome {
	return nil
}
