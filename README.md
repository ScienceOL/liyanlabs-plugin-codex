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

## Updating Codex & Plugin Versions

There are **two separate version layers** when using this plugin:

1. **Local `codex` CLI runtime version** (for example `0.174.0` → `0.175.0`): This plugin does **not** bundle `codex`. On the selected online Desktop/Runner, it resolves your device's `codex` executable in this order:
   1. `codex_binary` in plugin settings (if configured)
   2. `codex` on `PATH` (`codex.exe` / `codex.cmd` / `codex.bat` / `codex` on Windows)
   3. Bundled Codex Desktop app paths (macOS `/Applications/Codex.app/...`, Windows `OpenAI.Codex_*` / `%LOCALAPPDATA%\Programs\Codex` / `%APPDATA%\npm\codex.cmd`, Linux `/opt/Codex/...`)
2. **Plugin package version** (for example `3.0.0` → `3.1.0`): The standalone Go `plugin-provider/1` binary and Web/Mobile client modules declared in `plugin.json` and `package.json`. You only need a new plugin release when adapting to `codex app-server` protocol changes, `$CODEX_HOME` schema changes, new tools, bug fixes, or workbench UI improvements.

### For Plugin Users

#### Example 1: Updating the local `codex` CLI (`0.174.0` → `0.175.0`)

No plugin reinstall is required when upgrading your local `codex` CLI:

1. Upgrade `codex` on the machine running LiyanLabs Desktop/Runner:
   ```bash
   # npm
   npm install -g @openai/codex@latest

   # macOS Homebrew
   brew upgrade codex
   ```
   *(Or update the Codex Desktop app if you rely on its bundled binary.)*
2. Verify the new binary on that device:
   ```bash
   codex --version
   codex app-server --help
   ```
   If you previously pinned an explicit path in plugin settings (`codex_binary`), update that path or clear it to resume automatic discovery.
3. Open the **Codex** tab in LiyanLabs and click **Refresh**. The runtime version probe caches for up to **45 seconds**, after which the header shows the new version (for example `v0.175.0`).
4. **Switch active `app-server` sessions immediately (optional)**: The plugin reuses spawned `codex app-server --listen stdio://` child processes per `$CODEX_HOME` with a **10-minute idle TTL**. To make new turns immediately spawn the upgraded `codex` binary without waiting 10 minutes, toggle **Plugins → Codex → Disable → Enable** (or restart LiyanLabs Desktop).

#### Example 2: Updating the plugin package from the LiyanLabs Catalog (`v3.0.0` → `v3.1.0`)

1. Ensure the bound Desktop/Runner device is online.
2. Open **Plugins → Codex** in LiyanLabs (Web, Desktop, or Mobile).
3. When a newer `latest` release matching your device platform is available, an update banner appears at the top (`v3.0.0 → v3.1.0`). Click **Update to v3.1.0**.
4. LiyanLabs verifies the new package signature and digest on the selected Runner, retires the previous provider process, and installs `v3.1.0`. Your local Codex conversations remain untouched in `$CODEX_HOME`. If the new release modifies permissions or `configuration.json`, complete the prompted permission review or configuration save in plugin settings.
5. To try a pre-release (`next`) or switch back to an earlier release, expand **Version history → Show all versions**, pick the target version, and install it.

#### Example 3: Updating from a local `.tar.gz` build (Desktop only)

If a developer shares a custom build archive (for example `dist/packages/darwin-arm64/package.tar.gz`) or you build it yourself:

1. Open **LiyanLabs Desktop** on the target device and go to **Plugins**.
2. Click **Import local plugin** → **Choose plugin directory or archive**, and select `package.tar.gz` (matching your OS and CPU architecture).
3. LiyanLabs reads the plugin identity and version from `plugin.json`. Open the imported `v3.1.0` release and click **Install** to replace the older version on that device.

### For External Developers

#### Option A: Contributing an update to the official plugin (`com.liyanlabs.codex`)

1. Fork this repository and update the Go provider (`internal/`) or client UI (`client/`) as needed (for example, to support new `codex app-server` events, model capabilities, or UI features).
2. Run the full verification suite:
   ```bash
   npm install
   npm run typecheck
   npm test
   npm run build:client
   npm run verify:bundle
   go test -race ./...
   ```
3. Open a pull request against `ScienceOL/liyanlabs-plugin-codex`. Maintainers bump the version and publish the signed official release.

#### Option B: Maintaining & publishing your own custom/forked version (`com.acme.codex`, `3.0.0` → `3.1.0`)

Because `com.liyanlabs.*`, `liyanlabs.*`, and `opensdl.*` are reserved first-party namespaces, external forks published through self-service publishing must use your own `<namespace>.<slug>` plugin key (for example `com.acme.codex`).

1. **Update identity & bump version**:
   - Set `"name": "com.acme.codex"` and `"version": "3.1.0"` in `plugin.json` (and update `"version": "3.1.0"` in `package.json`).
   - Use SemVer without build metadata (pre-releases like `3.1.0-beta.1` publish to the `next` channel). Published `(plugin_key, version)` pairs are immutable and cannot be overwritten.
   - If you add or modify tools or settings, keep `tools.json`, `configuration.json`, and the Go provider's runtime `tools/list` output strictly aligned.
2. **Verify, build, and pack**:
   ```bash
   npm run typecheck
   npm test
   go test -race ./...

   # Build & pack for the current host platform
   node build.mjs

   # Or cross-compile and pack all four desktop targets
   node build.mjs --all --liyan /path/to/liyan
   ```
   Packed archives are written to `dist/packages/<platform>-<arch>/package.tar.gz`.
3. **Test locally on Desktop**:
   Open **LiyanLabs Desktop → Plugins → Import local plugin**, select `dist/packages/<platform>-<arch>/package.tar.gz`, install `v3.1.0`, and verify real turns and usage queries against your local `codex` CLI.
4. **Publish privately and optionally submit to the public marketplace**:
   Self-service publishing accepts one validated platform archive per `(plugin_key, version)` publication and automatically claims an unclaimed namespace on first publish (or claim explicitly via `POST /liyanlabs/api/v1/plugins/namespaces`).
   ```bash
   export LIYANLABS_TOKEN="<your-access-token>"
   export LIYANLABS_API_URL="https://liyanlabs.com"   # or your target API origin

   # Publish a private release to your account (latest for stable SemVer, next for pre-release)
   liyan plugin publish dist/packages/darwin-arm64/package.tar.gz --tag latest

   # Or publish and immediately submit for public marketplace review
   liyan plugin publish dist/packages/darwin-arm64/package.tar.gz \
     --tag latest \
     --public \
     --note "Support Codex CLI 0.175 app-server protocol"
   ```
   The CLI prints JSON containing `releaseId`. You can manage channels and lifecycle from the CLI or the plugin detail page's **Version history** panel:
   ```bash
   # Submit an already-published private release to the public marketplace
   liyan plugin submit --release-id "<release-uuid>" --note "Support Codex CLI 0.175"

   # Move latest or next dist-tag to a specific release
   liyan plugin tag com.acme.codex --tag latest --release-id "<release-uuid>"

   # Yank or restore a problematic release
   liyan plugin yank "<release-uuid>"
   liyan plugin yank "<release-uuid>" --undo

   # Set or clear a deprecation notice
   liyan plugin deprecate "<release-uuid>" --message "Please upgrade to 3.1.0"
   liyan plugin deprecate "<release-uuid>" --clear
   ```
   Once a marketplace submission is approved and signed by the platform, users who installed `com.acme.codex` automatically see the **Update to v3.1.0** banner.

## License

Licensed under the [MIT License](LICENSE). Icon provenance and license details are in `assets/SOURCE.md` and `assets/LICENSE.icon`.
