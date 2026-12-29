#!/bin/bash
# TLDR — statusline badge script for Claude Code
# Reads the tldr mode flag file and outputs a colored badge.
#
# Usage in ~/.claude/settings.json:
#   "statusLine": { "type": "command", "command": "bash /path/to/tldr-statusline.sh" }
#
# `node bin/install.js --with-statusline` sets this up for you.

DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
FLAG="$DIR/.tldr-active"

# Claude Code pipes in JSON that names the chat. Each chat has its own level in
# .tldr-sessions/ ("off" included); .tldr-active is the last one used anywhere.
# Keep the id pattern and the hashing the same as in tldr-session.js.
INPUT=""
[ -t 0 ] || IFS= read -r -d '' -t 1 INPUT
ID='"session_id"[[:space:]]*:[[:space:]]*"([^"]*)"'
if [[ $INPUT =~ $ID ]]; then
  SID="${BASH_REMATCH[1]}"
  if [[ $SID =~ ^[A-Za-z0-9_-]{1,64}$ ]]; then
    NAME="$SID"
  else
    NAME=$(printf '%s' "$SID" | { shasum -a 256 2>/dev/null || sha256sum; } | cut -d' ' -f1)
  fi
  [ -n "$NAME" ] && [ -f "$DIR/.tldr-sessions/$NAME" ] && FLAG="$DIR/.tldr-sessions/$NAME"
fi

# Refuse symlinks — a local attacker could point the flag at ~/.ssh/id_rsa and
# have the statusline render its bytes (including ANSI escape sequences) to
# the terminal every keystroke.
[ -L "$FLAG" ] && exit 0
[ ! -f "$FLAG" ] && exit 0

# Hard-cap the read at 64 bytes and strip anything outside [a-z0-9-] — blocks
# terminal-escape injection and OSC hyperlink spoofing via the flag contents.
MODE=$(head -c 64 "$FLAG" 2>/dev/null | tr -d '\n\r' | tr '[:upper:]' '[:lower:]')
MODE=$(printf '%s' "$MODE" | tr -cd 'a-z0-9-')

# Whitelist. Anything else, "off" included → render nothing rather than echo attacker bytes.
case "$MODE" in
  lite|full|ultra) ;;
  *) exit 0 ;;
esac

if [ "$MODE" = "full" ]; then
  printf '\033[38;5;172m[TLDR]\033[0m'
else
  SUFFIX=$(printf '%s' "$MODE" | tr '[:lower:]' '[:upper:]')
  printf '\033[38;5;172m[TLDR:%s]\033[0m' "$SUFFIX"
fi

