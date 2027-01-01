# dotfiles

My personal dotfiles and configuration, managed with [yadm](https://yadm.io).

## ⚠️ Disclaimer

These are **personal** dotfiles. This repository is public for convenience and
reference only — it is **not** intended as a general-purpose, install-anywhere
dotfiles framework.

- Configs are tailored to my machines, tools, and habits. They may not suit you.
- Things may change, break, or disappear without notice.
- **No warranty.** Read anything before you run it on your system.
- Copy the bits you find useful rather than adopting the whole thing wholesale.

## What's in here

Shell (fish in `.config/fish/`, plus `.zshrc`/`.zprofile`), tmux
(`.tmux.conf*`), Vim/Neovim/IdeaVim (`.vimrc`, `.config/nvim/`, `.ideavimrc`),
git (`.gitconfig`, `.gitignore_global`, `.config/git/hooks/`), Claude Code and
opencode settings (including agent status hooks, see below), the rest of
`.config/`, plus a handful of helper scripts.

## Usage

This repo is managed with **yadm**, which tracks dotfiles directly in `$HOME`
(no symlinks).

To use it on a fresh machine:

```sh
# install yadm first (e.g. via your package manager), then:
yadm clone git@github.com:alopexplenus/dotfiles.git
```

yadm will lay the files down in your home directory. Review before applying.

### Desktop and headless machines

Common files are tracked at their normal paths. Desktop-only files use yadm's
`##class.desktop` alternate suffix and are materialized only for the `desktop`
class. The current desktop-only files are the tmux pair, Kitty configuration and
`kitty-dropdown` toggle script (bound to F1), Tilda configuration (no longer
autostarted; its hotkey is moved off F1 to Shift+Super+F1), monitor movement, the `tm`
and `wk` workstation helpers, and
voice dictation configuration and tooling. `eyes` and `gdo` remain common.

Set the local class before materializing alternates:

```sh
yadm config local.class desktop
yadm alt
```

For a headless host, select the `headless` class instead:

```sh
yadm config local.class headless
yadm alt
```

Use `yadm alt` to inspect alternate handling. When changing classes, review
previously materialized files and the resulting yadm update, since files from a
previous class may need to be removed separately.

If you just want to browse or borrow a single file, clone it as a normal repo:

```sh
git clone git@github.com:alopexplenus/dotfiles.git
```

## Agent status files

Claude Code hooks in `.claude/settings.json` run `.local/bin/agent-status-hook`,
which keeps one small JSON file per session so other tools (e.g. an agents MCP)
can see what each agent is doing without reading its scrollback. The hook only
copies raw data from the hook input (no model calls), writes atomically
(temp file + rename), prints nothing and always exits 0.

Location: `${AGENT_STATUS_DIR:-${XDG_STATE_HOME:-~/.local/state}/agent-status}/<session_id>.json`

```json
{
  "v": 1,
  "session_id": "abc123",
  "cwd": "/home/nik/projects/foo",
  "transcript_path": "/home/nik/.claude/projects/.../abc123.jsonl",
  "status": "idle",
  "event": "Stop",
  "updated_at": "2027-01-01T12:00:00Z",
  "prompt": "first non-empty line of the last prompt",
  "prompt_at": "2027-01-01T11:58:00Z",
  "last_message": "...last 500 chars of the last assistant message",
  "last_message_at": "2027-01-01T12:00:00Z",
  "waiting": null
}
```

| Hook | Argument | Sets |
| --- | --- | --- |
| `UserPromptSubmit` | `prompt` | `status: "working"`, `prompt` (≤200 chars), `prompt_at` |
| `Stop` | `stop` | `status: "idle"`, `last_message` (tail, ≤500 chars), `last_message_at` |
| `Notification` (permission, idle and elicitation prompts) | `notify` | `status: "waiting"`, `waiting: {type, message}` (message ≤300 chars) |
| `SessionEnd` | `end` | `status: "ended"` |

Every event also updates `v`, `session_id`, `cwd`, `transcript_path`, `event`
(the hook event name) and `updated_at` (UTC). Other fields keep their previous
values. `waiting` is `null` except after a notification. Timestamps are ISO 8601
UTC. Files are never deleted; readers should ignore stale ones by
`updated_at`/`status`. Sessions killed without `SessionEnd` stay in their last
status. Test: `.config/agent-status/tests/test_agent_status_hook.sh`.
