package main

import (
	"context"
	"os"
	"os/signal"
	"syscall"

	"github.com/scienceol/liyanlabs-plugin-codex/internal/provider"
	"github.com/scienceol/liyanlabs-plugin-codex/internal/service"
)

func main() {
	cfg, err := provider.ReadBootstrap()
	if err != nil {
		os.Exit(1)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	svc := service.New(service.Options{
		ConfiguredHome:   cfg.Configuration["codex_home"],
		ConfiguredBinary: cfg.Configuration["codex_binary"],
		IncludeWSL:       true,
	})
	srv := provider.NewServer(svc)
	defer srv.Close()

	if serveErr := srv.Serve(ctx, os.Stdin, os.Stdout); serveErr != nil {
		os.Exit(1)
	}
}
