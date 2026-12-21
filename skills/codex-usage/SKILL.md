---
name: codex-usage
description: Browse local Codex history, run and steer tasks, answer approvals, and monitor ChatGPT subscription usage.
---

# Use Local Codex

Use the current authorized installation on its explicitly selected online
device. Discover the host-prefixed tool names from the active tool list; the
declared names live under `codex.*`.

- **Discovery & Usage**:
  - `codex.overview`: inspect runtime availability/version and discovered homes, profiles, and running WSL homes.
  - `codex.account.status`: inspect ChatGPT plan, expiry, 5-hour/7-day rate limits, credits, spend controls, `codexHeld` status, reset credits, token usage summary, and local stats.
  - `codex.models.list`: list available models and supported reasoning efforts for a home.
- **History & Conversation Execution**:
  - `codex.threads.list`: list persisted conversations with cursor pagination, workspace (`cwd`), search, archived, and `modelProvider` filters.
  - `codex.thread.read`: inspect paginated turns, messages, reasoning summaries, commands, file diffs, active turn state, and pending approvals.
  - `codex.thread.start`: start a new Codex thread and run its first turn asynchronously. When invoked from a workspace-bound LiyanLabs conversation without an explicit `cwd`, it defaults to that conversation's bound local directory.
  - `codex.turn.send`: resume an existing thread (preserving its saved `model_provider`) and start a new turn asynchronously.
  - `codex.turn.poll` / `codex.task.status`: inspect incremental events or a concise status summary for an active or finished turn.
  - `codex.turn.steer` / `codex.turn.interrupt`: steer or interrupt an active turn.
  - `codex.approval.respond`: resolve pending command, file-change, permissions, or user-input prompts (`accept`, `accept_for_session`, `decline`, `cancel`, plus `answers`).
  - `codex.thread.manage`: rename, archive, unarchive, or fork a thread.
- **Auth & Destructive Actions** (require explicit confirmation):
  - `codex.auth.login_start` / `codex.auth.login_status` / `codex.auth.login_cancel`: manage browser PKCE or device-code login for a home.
  - `codex.thread.delete`: permanently delete a persisted thread and update the local Codex catalog.
  - `codex.quota.reset_consume`: redeem a ChatGPT rate-limit reset credit.

Report unavailable devices, missing runtimes, held accounts, and failed turns
directly without inventing results. Never expose raw local executable paths or
account credentials in summaries.
