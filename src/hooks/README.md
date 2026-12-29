# TLDR hooks

The Claude Code plugin includes these hooks and turns them on by itself. Without
the plugin, `node bin/install.js --only claude --hooks-only` from a clone, or
`npx --allow-git=root -y github:0p9b/TLDR -- --only claude`, copies them to
`~/.claude/hooks/tldr/` and adds them to `settings.json`. Codex, Grok, Cursor,
Antigravity and ZCode get the same scripts in their own folders.

## Files

| File | Job |
|---|---|
| `tldr-activate.js` | Runs when a chat starts. Gives the model the rules of the chat's level. `--format=` picks the output shape the agent expects. |
| `tldr-mode-tracker.js` | Runs on every prompt. Changes the level on `/tldr <level>`, "stop tldr" or "normal mode", and adds a one-line reminder while TLDR is on. |
| `tldr-session.js` | Which level each chat is at and what to tell the model. Also used by the opencode plugin and the Pi extension. |
| `tldr-ruleset.js` | The rules themselves, for every level. The only place to edit the wording. |
| `tldr-config.js` | Default level, level names, safe reading and writing of the level files. |
| `tldr-hook-input.js` | Reads the JSON the agent sends to a hook. `TLDR_DEBUG=1` / `TLDR_DEBUG_FILE` log its key names only. |
| `tldr-statusline.sh`, `.ps1` | The `[TLDR]` badge. |
| `install.*`, `tldr-install.*`, `uninstall.*` | Kept for old links. They forward to `bin/install.js --hooks-only`. |
| `checksums.sha256` | Checked when the files are downloaded. Regenerate it after editing a hook. |

## Levels

- A new chat starts at your default level. A resumed or compacted chat keeps its own.
- `/tldr` uses the [configured level](../../docs/INSTALL.md#set-the-default-level), or `ultra` if the default is `off`. It changes only this chat.
- Cursor, Antigravity and ZCode only run a hook when a chat starts. There, the
  `/tldr` skill changes the level, for that chat.

Two things are stored in the agent's config folder (`$CLAUDE_CONFIG_DIR`,
default `~/.claude`):

- `.tldr-sessions/<chat id>`: the level of one chat. Removed after 30 days without use.
- `.tldr-active`: the last level used in any chat. Missing means off.

Both are written atomically and never through a symlink.

## Statusline badge

The badge is opt-in: `node bin/install.js --only claude --with-statusline`. An
existing statusline is never replaced.

**Manual setup:** If you need to configure it yourself, add one of these to `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "bash /path/to/tldr-statusline.sh"
  }
}
```

```json
{
  "statusLine": {
    "type": "command",
    "command": "powershell -ExecutionPolicy Bypass -File C:\\path\\to\\tldr-statusline.ps1"
  }
}
```

Use the real path: `~/.claude/hooks/tldr/` for a hook install, or the plugin's own folder.

**Custom statusline:** If you already have a statusline script, add this snippet to it. It shows the last level used in any chat; to show the level of the current chat, call `tldr-statusline.sh` and pass it the JSON your script receives on stdin.

```bash
tldr_text=""
tldr_flag="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/.tldr-active"
if [ -f "$tldr_flag" ]; then
  tldr_mode=$(cat "$tldr_flag" 2>/dev/null)
  if [ "$tldr_mode" = "full" ] || [ -z "$tldr_mode" ]; then
    tldr_text=$'\033[38;5;172m[TLDR]\033[0m'
  else
    tldr_suffix=$(echo "$tldr_mode" | tr '[:lower:]' '[:upper:]')
    tldr_text=$'\033[38;5;172m[TLDR:'"${tldr_suffix}"$']\033[0m'
  fi
fi
```

Badge examples:
- `/tldr full` → `[TLDR]`
- `/tldr ultra` → `[TLDR:ULTRA]`

## Uninstall

Plugin: disable or remove the plugin in Claude Code.

Hook install: `node bin/install.js --uninstall --hooks-only` removes the hooks
only. `npx --allow-git=root -y github:0p9b/TLDR -- --uninstall` removes TLDR from every agent.

By hand: delete `~/.claude/hooks/tldr/`, remove the TLDR entries under
`SessionStart`, `UserPromptSubmit` and `statusLine` in `settings.json`, then
delete `.tldr-active` and `.tldr-sessions/`.
