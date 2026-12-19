# Where `install.sh` puts the prompt

`install.sh` copies [`TLDR.md`](../TLDR.md) to the rules file of each agent below. It needs no Node. For hooks, plugins and the other agents, use the [full installer](../docs/INSTALL.md).

| # | Agent | File | What happens to an existing file |
|---|---|---|---|
| 1 | claude (Claude Code) | `~/.claude/CLAUDE.md` | Replaced, with a `.bak` copy |
| 2 | gemini (Gemini-compatible agents) | `~/.gemini/AGENTS.md` | Replaced, with a `.bak` copy |
| 3 | codex (Codex CLI) | `~/.codex/AGENTS.md` | Replaced, with a `.bak` copy |
| 4 | agents that read the home folder | `~/AGENTS.md` | Replaced, with a `.bak` copy |
| 5 | opencode | `~/.config/opencode/AGENTS.md` | Replaced, with a `.bak` copy |
| 6 | droid (Factory Droid) | `~/.factory/AGENTS.md` | Replaced, with a `.bak` copy |
| 7 | pi (Pi Coding Agent) | `~/.pi/agent/AGENTS.md` | Replaced, with a `.bak` copy |
| 8 | hermes (only with `--with-hermes`) | `~/.hermes/SOUL.md` | Kept, with the prompt added in a marked block |
| 9 | grok (Grok Build CLI) | `~/.grok/AGENTS.md` | Replaced, with a `.bak` copy |

It also writes the `/tldr` command and the Claude Code skill:

| Agent | File |
|---|---|
| Claude Code | `~/.claude/commands/tldr.md` and `~/.claude/skills/tldr/SKILL.md` |
| opencode | `~/.config/opencode/commands/tldr.md` |
| Droid | `~/.factory/commands/tldr.md` |
| Cursor | `~/.cursor/commands/tldr.md` |

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/0p9b/TLDR/main/install.sh | bash -s --
```

Add Hermes:

```bash
curl -fsSL https://raw.githubusercontent.com/0p9b/TLDR/main/install.sh | bash -s -- --with-hermes
```

Add `--dry-run` to either command to print the paths without writing.

## Check

```bash
for p in ~/.claude/CLAUDE.md ~/.gemini/AGENTS.md ~/.codex/AGENTS.md \
         ~/AGENTS.md ~/.config/opencode/AGENTS.md ~/.factory/AGENTS.md \
         ~/.pi/agent/AGENTS.md ~/.grok/AGENTS.md; do
  grep -q "^## Prime directive" "$p" 2>/dev/null && echo "ok       $p" || echo "missing  $p"
done
grep -q "^## Prime directive" ~/.hermes/SOUL.md 2>/dev/null && echo "ok       ~/.hermes/SOUL.md" || echo "missing  ~/.hermes/SOUL.md"
```
