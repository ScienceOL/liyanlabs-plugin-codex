---
name: codex-setup
description: Configure and verify the local Codex plugin on the explicitly selected online device.
---

# Configure Local Codex

Use the installation and device in the current setup context. The selected
online Desktop or Runner communicates directly with the local Codex CLI
(`codex app-server`) and the user's `$CODEX_HOME` data stores on that device.

1. Call `plugin_setup` with `action: "status"`, this installation ID, and the
   user's `language` (`zh`, `en`, or `ja`). If the plugin is disabled or the
   selected device is offline, explain how to bring that exact device back
   online. Do not switch devices or fall back to server execution.
2. If status returns `questions`, pass the exact array unchanged to
   `ask_user_question` as the only tool call, then apply the answers with
   `action: "configure"` and the current revision.
3. If a connection is required, call `plugin_setup` with `action: "connect"`
   and the current revision. Both `codex_home` and `codex_binary` are optional:
   leave them empty for automatic discovery of `$CODEX_HOME` (plus sibling
   profile directories and running WSL distros) and the local `codex` binary.
4. Query `action: "wait_connection"` with the returned `connection.action_id`
   until the device profile is saved, then run `action: "reconcile"`.
5. Verify readiness with `codex.overview` and `codex.account.status`. If the
   selected home is signed out, guide the user to sign in using the Codex tab
   (`codex.auth.login_start` with `browser_pkce` on desktop or `device_code`
   from mobile/remote devices) or `codex login` on that same device.

Credentials stay strictly inside the local Codex store (`auth.json` or the
system keychain) on the selected device and never enter chat or server state.
Use the separate `codex-usage` skill for browsing threads, running tasks,
handling approvals, and tracking subscription usage.
