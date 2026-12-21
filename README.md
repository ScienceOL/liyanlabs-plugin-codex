# LiyanLabs Official Codex Plugin (`com.liyanlabs.codex`)

Standalone official native plugin repository for integrating a user's local Codex CLI (`codex app-server`), `$CODEX_HOME` profiles/WSL environments, interactive approvals, and subscription/quota visibility into LiyanLabs Web, Desktop, and Mobile.

## Repository Layout

- `plugin.json`, `tools.json`, `configuration.json` — plugin manifest, 18-tool catalog, and optional zero-config settings.
- `cmd/liyanlabs-plugin-codex/`, `internal/` — pure-Go `plugin-provider/1` stdio provider binary.
- `client/shared/` — standalone host types, strict tool decoders, incremental turn reducer, demand-owned resource streams, and workspace hooks.
- `client/web/` — Web/Desktop split-pane Codex Workbench (`client/dist/web.js`).
- `client/native/` — React Native mobile workbench (`client/dist/native.js`).
- `client/build.mjs` & `tools/verify-bundle.mjs` — deterministic esbuild (`0.27.7`) bundler and Node VM bundle verifier.
- `build.mjs` — cross-platform Go + client build, staging, and optional `liyan plugin validate/pack`.

## Prerequisites

- Go 1.24+
- Node.js 22+ and npm
- Optional for packaging/import: `liyan` CLI on `PATH`

## Local Development & Verification

```bash
npm install
npm run typecheck
npm test
npm run build:client
npm run verify:bundle
go test -race ./...
```

## Building & Local Import

Build and stage for the current platform:

```bash
node build.mjs
```

Build and stage all four Desktop targets (`windows-x64`, `linux-x64`, `darwin-x64`, `darwin-arm64`):

```bash
node build.mjs --all
```

When `liyan` is installed, `build.mjs` automatically validates and packs each staged directory into `dist/packages/<platform>-<arch>/` for local import. Pass `--skip-pack` to build binaries, client bundles, and staged directories without invoking `liyan`.

## License

Licensed under the [MIT License](LICENSE). Icon provenance and license details are in `assets/SOURCE.md` and `assets/LICENSE.icon`.
