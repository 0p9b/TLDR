# Install TLDR

One installer for every AI coding agent on your machine — plus a separate **prompt-only** path if you only want [`TLDR.md`](../TLDR.md) copied into config files.

Overview and repo map: **[README.md](../README.md)**.

If you just want it to work, run the one-liner below. To see exactly what gets touched, scroll down.

## One-liner (full stack)

Requires **Node ≥18**. Detects agents, installs plugins/extensions/skills/hooks as appropriate.

**macOS / Linux / WSL / Git Bash**

```bash
npx --allow-git=root -y github:0p9b/TLDR
```

`--allow-git=root` lets npm 12 and later fetch this one package from GitHub. Without it they stop with `EALLOWGIT`. Older versions ignore it.

Equivalent from a clone: `node bin/install.js`

**Prompt only (no Node)** — copies [`TLDR.md`](../TLDR.md) to standard agent paths; see [README.md#install--prompt-only-installsh](../README.md#install--prompt-only-installsh):

```bash
curl -fsSL https://raw.githubusercontent.com/0p9b/TLDR/main/install.sh | bash -s --
```

**Windows (PowerShell 5.1+)**

```powershell
irm https://raw.githubusercontent.com/0p9b/TLDR/main/install.ps1 | iex
```

What it does:

- Auto-detects every supported agent installed on your machine (Claude Code, Cursor, Codex, etc.).
- For each one, runs that agent's native install path (plugin / extension / rule file / `npx skills add`).
- Wires session hooks for agents that have them. The statusline badge is opt-in (`--with-statusline`).
- Keeps a record in `~/.tldr/install.json`, so updating and uninstalling touch only what TLDR put there.
- Skips anything you don't have. Safe to re-run. ~30 seconds end-to-end.

Want to preview before installing? Use `--dry-run`:

```bash
npx --allow-git=root -y github:0p9b/TLDR -- --dry-run
```

## Per-agent install

If you want to install for one agent (or want to know exactly what command runs under the hood), use the table below. Every row also works as `--only <id>` to the unified installer.

| Agent | Install command | Auto-activates? |
|---|---|:-:|
| **Claude Code** | `claude plugin marketplace add 0p9b/TLDR && claude plugin install tldr@tldr` | Yes |
| **Gemini CLI** | `gemini extensions install https://github.com/0p9b/TLDR` | Yes |
| **opencode** | `node bin/install.js --only opencode` *(or `npx --allow-git=root -y github:0p9b/TLDR -- --only opencode`)* | Yes (plugin + AGENTS.md) |
| **OpenClaw** | `npx --allow-git=root -y github:0p9b/TLDR -- --only openclaw` | Yes (workspace skill + SOUL.md) |
| **Hermes Agent** | `npx --allow-git=root -y github:0p9b/TLDR -- --only hermes` *(or `node bin/install.js --only hermes` from a clone)* | Yes (SOUL.md merge + native skills under `~/.hermes/skills/productivity/`) |
| **Codex CLI** | `node bin/install.js --only codex` *(or `npx --allow-git=root -y github:0p9b/TLDR -- --only codex`)* | Yes (global `~/.codex/AGENTS.md` + skill) |
| **Pi Coding Agent** | `node bin/install.js --only pi` *(or `npx --allow-git=root -y github:0p9b/TLDR -- --only pi`)* | Yes (global `~/.pi/agent/AGENTS.md` + skill) |
| **Grok Build CLI** | `node bin/install.js --only grok` *(or `npx --allow-git=root -y github:0p9b/TLDR -- --only grok`)* | Yes (global `~/.grok/AGENTS.md` + skill) |
| **oh-my-pi** | `node bin/install.js --only omp` *(or `npx --allow-git=root -y github:0p9b/TLDR -- --only omp`)* | Yes (global `~/.omp/agent/AGENTS.md` + skill) |
| **Prime Agent** | `node bin/install.js --only prime` | Yes (global `~/.prime/agent/AGENTS.md` + skill) |
| **dsh** | `node bin/install.js --only dsh` | Yes (global `~/.dsh/AGENTS.md` + skill) |
| **ZCode** | `node bin/install.js --only zcode` | Yes (global `~/.zcode/AGENTS.md` + skill) |
| **Mistral Vibe** | `node bin/install.js --only mistral` | Yes (global `~/.vibe/AGENTS.md` + skill) |
| **Lite Agent** | `node bin/install.js --only lite-agent` | Yes (global `~/.lite-agent/AGENTS.md` + skill) |
| **A0 Lite** | `node bin/install.js --only a0lite` | Yes (global `~/.a0lite/config/.a0lite/AGENTS.md` + skill) |
| **Cursor** | `node bin/install.js --only cursor` *(or `npx --allow-git=root -y github:0p9b/TLDR -- --only cursor`)* | Skill (`/tldr`) at `~/.cursor/skills/`; cursor-agent has no global rules file, so always-on needs a manual rule file (see Always-on rules) |
| **Windsurf** | `npx skills add 0p9b/TLDR -a windsurf` | Per-session by default; copy the rule file by hand for always-on |
| **Cline** | native (`~/.cline/CLINE.md` + `~/.cline/skills/`) | Always-on |
| **GitHub Copilot** *(soft probe)* | `curl` the rule body into `.github/copilot-instructions.md` | Repo-wide instructions (see Always-on rules) |
| **Continue** | `npx skills add 0p9b/TLDR -a continue` | No — say `/tldr` |
| **Kilo Code** | `npx skills add 0p9b/TLDR -a kilo` | No |
| **Roo Code** | `npx skills add 0p9b/TLDR -a roo` | No |
| **Augment Code** | `npx skills add 0p9b/TLDR -a augment` | No |
| **Aider Desk** | `npx skills add 0p9b/TLDR -a aider-desk` | No |
| **Sourcegraph Amp** | `npx skills add 0p9b/TLDR -a amp` | No |
| **IBM Bob** | `npx skills add 0p9b/TLDR -a bob` | No |
| **Crush** | `npx skills add 0p9b/TLDR -a crush` | No |
| **Devin (terminal)** | `npx skills add 0p9b/TLDR -a devin` | No |
| **Droid (Factory)** | `npx skills add 0p9b/TLDR -a droid` | No |
| **ForgeCode** | `npx skills add 0p9b/TLDR -a forgecode` | No |
| **Block Goose** | `npx skills add 0p9b/TLDR -a goose` | No |
| **iFlow CLI** | `npx skills add 0p9b/TLDR -a iflow-cli` | No |
| **Kiro CLI** | `npx skills add 0p9b/TLDR -a kiro-cli` | No |
| **OpenHands** | `npx skills add 0p9b/TLDR -a openhands` | No |
| **Qwen Code** | `npx skills add 0p9b/TLDR -a qwen-code` | No |
| **Atlassian Rovo Dev** | `npx skills add 0p9b/TLDR -a rovodev` | No |
| **Tabnine CLI** | `npx skills add 0p9b/TLDR -a tabnine-cli` | No |
| **Trae** | `npx skills add 0p9b/TLDR -a trae` | No |
| **Warp** | `npx skills add 0p9b/TLDR -a warp` | No |
| **Replit Agent** | `npx skills add 0p9b/TLDR -a replit` | No |
| **JetBrains Junie** *(soft probe)* | `npx skills add 0p9b/TLDR -a junie` | No |
| **Qoder** *(soft probe)* | `npx skills add 0p9b/TLDR -a qoder` | No |
| **Google Antigravity** | `node bin/install.js --only antigravity` *(or `npx --allow-git=root -y github:0p9b/TLDR -- --only antigravity`)* | Yes (global `~/.gemini/config/AGENTS.md` + skill) |

"Soft probe" = installer won't auto-detect these without `--only <id>` because there's no reliable always-on signal (Copilot subscription state is auth-gated; the others have no CLI / config-dir-only). Pass the flag when you want them.

For "auto-activates? No" agents, type `/tldr` once per session (or use natural-language triggers like "talk like TLDR", "tldr mode").

Full agent matrix (with detection rules) is in `bin/lib/providers.js`.

## Manual install (no `curl | bash`)

If you'd rather see exactly what runs:

```bash
# Clone the repo
git clone https://github.com/0p9b/TLDR.git
cd TLDR

# Preview every command the installer would run
node bin/install.js --dry-run --all

# Inspect the agent matrix
node bin/install.js --list

# Install for everything detected
node bin/install.js --all
```

Useful flags:

| Flag | What |
|---|---|
| `--all` | Turn on hooks. |
| `--with-statusline` | Also wire the Claude Code statusline badge. (Default: off.) |
| `--hooks-only` | Claude Code only: install or uninstall the hooks and leave the plugin as it is. |
| `--minimal` | Plugin / extension only. No hooks. |
| `--only <id>` | One agent only. Repeatable: `--only claude --only cursor`. |
| `--dry-run` | Print every command. TLDR writes nothing. (It still asks CLIs such as `claude` what is installed, and they may write files of their own.) |
| `--with-hooks` / `--no-hooks` | Turn session hooks on or off, for every agent that has them. Claude Code gets them only when the plugin, which has its own, isn't there. (Default: on.) |
| `--skip-skills` | Don't run the npx-skills auto-detect fallback when nothing else matched. |
| `--config-dir <path>` | Claude Code config dir for hook files + `settings.json`. **Does NOT scope** `claude plugin install`, `gemini extensions install`, opencode (`XDG_CONFIG_HOME`), or openclaw (`OPENCLAW_WORKSPACE`) — those use their own paths. Default: `$CLAUDE_CONFIG_DIR` or `~/.claude`. `~` is expanded. |
| `--non-interactive` | Never prompt; use defaults. (Auto when stdin is not a TTY.) |
| `--no-color` | Disable ANSI colors. |
| `--list` | Print full agent matrix and exit. |
| `--force` | Update targets that are already installed, and overwrite TLDR files you have edited. |
| `--uninstall` | Remove everything. See below. |

## Always-on rules

For agents without a hook system (Cursor, Windsurf, Cline, Copilot, and friends), the always-on path is a static rule file. Pull the rule body in by hand:

```bash
curl -fsSL https://raw.githubusercontent.com/0p9b/TLDR/main/src/rules/tldr-activate.md \
  > .cursor/rules/tldr.mdc   # or .windsurf/rules/tldr.md, .clinerules/tldr.md, .github/copilot-instructions.md
```

Single source: [`src/rules/tldr-activate.md`](../src/rules/tldr-activate.md).

## Verify

After install, three quick checks:

**1. See what got installed.**

```bash
node bin/install.js status
```

It lists every agent that has TLDR, which parts are there, whether they are up to date, and agents it found without TLDR. It changes nothing. An agent you expected but don't see was not detected, most likely because its command isn't on `PATH`; `node bin/install.js --list` shows how each one is detected.

**2. Talk to Claude Code.**

Open Claude Code, type `/tldr`. It confirms the level. Then ask "What are closures in JS?": the answer should come first, in one or two short sentences.

**3. Check the level.**

```bash
cat "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/.tldr-active"
# expected output: full
```

If it's missing or empty, the SessionStart hook didn't fire. See troubleshooting below.

That file holds the last level used in any chat. Each chat also keeps its own level in `.tldr-sessions/`, so `/tldr ultra` in one chat does not change another. A new chat starts at your default level; a resumed one keeps its own.

With `--with-statusline`, Claude Code shows `[TLDR]` (orange) at the bottom.

Cursor, Antigravity and ZCode only run a hook when a chat starts. There, change the level with the `/tldr` skill or by asking; it holds for that chat.

## Updating

From a git clone (or the cache at `~/.tldr/src`):

```bash
tldr update                 # fetch + fast-forward (or latest vX.Y.Z tag) + reinstall
node bin/install.js update  # same
tldr update --check         # report only
tldr update --ref v0.23.0   # pin a tag/branch
tldr update --dry-run       # plan only
```

Uses the local TLDR checkout when you are inside that repo; otherwise clones/updates `~/.tldr/src`. After the tree moves, or on the first clone, re-runs the installer for what is recorded in `~/.tldr/install.json`, so hooks/skills/rules refresh, with the same options as the first install. A TLDR file you have edited is left as it is, and named; `--force` on an install overwrites it. `update --force` also hard-resets the **local** checkout when a fast-forward fails; it never force-pushes.

Installing or updating over v0.21.0 or older also removes the files of features TLDR has dropped (seven extra skills, with their opencode commands and agents). A file you edited stays and is named.

If a rules or config file is a symlink (a dotfiles repo, say), the installer replaces the link with a regular file that has the same content plus TLDR's. The file it pointed at is left as it was.

Which version an install command gives you:

| Command | Version |
|---|---|
| `npx --allow-git=root -y github:0p9b/TLDR` | the current `main`; add `#v0.23.0` for a release |
| `install.sh`, `install-full.sh`, `install.ps1` piped from the web | the latest release tag, or `TLDR_REF` |
| `src/hooks/*.sh` and `*.ps1` piped from the web | the version in `PINNED_REF` (`bin/lib/manifest.js`), or `TLDR_REF` |

## Uninstall

```bash
npx --allow-git=root -y github:0p9b/TLDR -- --uninstall
```

What it removes:

- TLDR hook entries from `$CLAUDE_CONFIG_DIR/settings.json` (default `~/.claude/`; matched by TLDR hook script paths).
- Hook files in `$CLAUDE_CONFIG_DIR/hooks/` — the `tldr/` folder, and the loose `tldr-*` files older versions left there.
- The Claude Code plugin and the Gemini CLI extension (if installed).
- The opencode native plugin (`~/.config/opencode/plugins/tldr/`, the `plugin` entry from `opencode.json` if there is one, our skill/command files, the TLDR block from `AGENTS.md`, and the opencode level files).
- The OpenClaw workspace skill folder and the marker-fenced block from `~/.openclaw/workspace/SOUL.md` (when present).
- The Hermes managed block from `~/.hermes/SOUL.md` and TLDR skill dirs under `~/.hermes/skills/productivity/` (when present).
- The rules, skills, hooks and extension of every other agent it installed for, including `npx skills` installs it made itself. TLDR's own folders go as a whole, with any edits you made inside them.
- Unedited files of features older versions shipped and TLDR has since dropped. Edited ones stay and are named.
- The level files: `.tldr-active` and `.tldr-sessions/`.

What it does **not** remove:

- A skill you added yourself with `npx skills add`. Run `npx skills remove tldr -g`.
- Your own text around the TLDR block in a rules file.

## Troubleshooting

**"Install script broke. What now?"**

Open your agent in this repo and say:

> "Read CLAUDE.md and docs/INSTALL.md. Install TLDR for me."

Still broken? [Open an issue](https://github.com/0p9b/TLDR/issues).

**"I ran the installer but Claude Code isn't talking TLDR."**

1. Run `node bin/install.js status`. If Claude Code isn't listed, `claude` isn't on `PATH`. Fix that first.
2. Open `$CLAUDE_CONFIG_DIR/settings.json` (default `~/.claude/settings.json`) and look for `"hooks"` containing `tldr-activate.js` and `tldr-mode-tracker.js`. If missing, re-run with `--force`.
3. Check `$CLAUDE_CONFIG_DIR/.tldr-active` exists with content `full`. If not, the SessionStart hook silent-failed — check `$CLAUDE_CONFIG_DIR/hooks/tldr/` for the JS files and try `node $CLAUDE_CONFIG_DIR/hooks/tldr/tldr-activate.js < /dev/null` to see if it errors.
4. Restart Claude Code. The SessionStart hook only fires on session start, not mid-session.

**"Hooks failing on Windows."**

- Use `install.ps1`, not `install.sh`. Git Bash works for the shell version, but the hook side wires PowerShell counterparts (`tldr-statusline.ps1`).
- PowerShell 5.1 minimum. Check with `$PSVersionTable.PSVersion`.
- If `irm | iex` blocks on execution policy: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` for the install session, then re-run.
- Long-running issues: see `docs/install-windows.md` in the repo for manual fallback.

**"My `settings.json` got mangled."**

The installer reads comments and trailing commas, changes only its own entries, and leaves a file it cannot parse alone. If something still went wrong:

1. Check for a backup at `$CLAUDE_CONFIG_DIR/settings.json.bak` (your file as it was before TLDR first changed it).
2. If no backup, restore from your shell history or version control.
3. File an issue with the broken `settings.json` content (redacted) — that file passing validation but breaking Claude Code is a bug we want to fix.

**"I'm in a managed env where I can't install hooks."**

Install without them (`node bin/install.js --no-hooks`), or add the rules to one repository by hand as in [Always-on rules](#always-on-rules). Nothing outside that repository changes.

**"npm says `EALLOWGIT`."**

npm 12 refuses packages from GitHub unless you allow them. Add the flag: `npx --allow-git=root -y github:0p9b/TLDR`. It applies to that one command.

**"`npx skills add` errored on a profile slug."**

The profile slug must exist in [vercel-labs/skills](https://github.com/vercel-labs/skills). If a row in the table above 404s, the upstream profile was renamed or removed — open an issue, we'll update.

## Privacy

The installer doesn't phone home. It writes to:

- `$CLAUDE_CONFIG_DIR` (default `~/.claude/`) — hooks, level files, `settings.json` merge.
- `~/.tldr/install.json` — the record of what was installed where.
- Each agent's own config location — Cursor's `.cursor/rules/`, Windsurf's `.windsurf/rules/`, opencode's `~/.config/opencode/`, etc.
- `~/.openclaw/workspace/` (only with `--only openclaw`) — OpenClaw's global workspace skill + SOUL.md bootstrap.
- `~/.hermes/SOUL.md` and `~/.hermes/skills/productivity/` (only with Hermes / `--only hermes`) — ruleset merge + skill suite copy.

No telemetry. No analytics. Run from a clone or via npx, the installer's own code makes no network calls — files are copied locally. One exception: run detached from any checkout (the rare curl-fallback path), it downloads the hook files from raw.githubusercontent.com pinned to a fixed commit or release tag, never a branch, and verifies each against a SHA-256 manifest before wiring anything. Network requests also happen indirectly through the per-agent CLIs it shells out to — `claude plugin marketplace add`, `claude plugin install`, `gemini extensions install`, and `npx -y skills add`. Each fetches from its own registry (Anthropic / GitHub / npm). Source: [`bin/install.js`](../bin/install.js). After install: zero network calls, ever — full statement in [SECURITY.md → Privacy & Telemetry](../.github/SECURITY.md#privacy--telemetry).

---

Stuck? Open an issue: <https://github.com/0p9b/TLDR/issues>
