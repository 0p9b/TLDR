# Install guide

Everything about installing, checking, updating and removing TLDR. For a short overview, read the [README](../README.md).

- [Install](#install)
- [Supported agents](#supported-agents)
- [Installer options](#installer-options)
- [Set the default level](#set-the-default-level)
- [Turn TLDR on for every chat by hand](#turn-tldr-on-for-every-chat-by-hand)
- [Check the install](#check-the-install)
- [Update](#update)
- [Uninstall](#uninstall)
- [Troubleshooting](#troubleshooting)
- [What the installer writes and downloads](#what-the-installer-writes-and-downloads)

## Install

You need [Node](https://nodejs.org) 18 or newer. Run this in a terminal:

```bash
npx --allow-git=root -y github:0p9b/TLDR
```

`--allow-git=root` lets npm 12 and newer run a package straight from GitHub. It applies to this one command.

The installer looks for coding agents on your machine and sets up each one it finds. To see the plan without changing anything, add `-- --dry-run`.

When it finishes, start a new chat. An open chat does not pick up TLDR.

### Install from a clone

```bash
git clone https://github.com/0p9b/TLDR.git
cd TLDR
node bin/install.js
```

### Install on Windows

Run this in PowerShell 5.1 or newer:

```powershell
irm https://raw.githubusercontent.com/0p9b/TLDR/main/install.ps1 | iex
```

If it fails, use the [Windows fallback](install-windows.md).

### Install only the Claude Code plugin

Type these inside Claude Code:

```text
/plugin marketplace add 0p9b/TLDR
/plugin install tldr@tldr
```

The plugin has the skill, the `/tldr` command and the session hooks.

### Install only the prompt, without Node

**`install.sh` replaces the rules file that is already there, such as `~/.claude/CLAUDE.md`.** It keeps a dated `.bak` copy beside it. The full installer adds to your file instead.

```bash
curl -fsSL https://raw.githubusercontent.com/0p9b/TLDR/main/install.sh | bash -s --
```

Add `--dry-run` to see the paths first. Add `--with-hermes` to merge the prompt into `~/.hermes/SOUL.md`.

### Which version you get

| Command | Version |
|---|---|
| `npx --allow-git=root -y github:0p9b/TLDR` | The current `main` |
| `npx --allow-git=root -y github:0p9b/TLDR#v0.25.0` | That release |
| `install.sh`, `install-full.sh` or `install.ps1`, piped from the web | The latest release, or the tag in `TLDR_REF` |

## Supported agents

TLDR supports 45 agents. To install for one agent, pass its id:

```bash
npx --allow-git=root -y github:0p9b/TLDR -- --only codex
```

For several, separate the ids with commas: `--only claude,codex,gemini`.

### On from the first message

| Agent | Id | What it gets |
|---|---|---|
| Claude Code | `claude` | Plugin with the skill, the command and hooks |
| Gemini CLI | `gemini` | Extension |
| opencode | `opencode` | Plugin, `/tldr` command, skill, and rules in `~/.config/opencode/AGENTS.md` |
| Codex CLI | `codex` | Hooks, skill, and rules in `~/.codex/AGENTS.md` |
| Pi Coding Agent | `pi` | Extension, skill, and rules in `~/.pi/agent/AGENTS.md` |
| Feynman | `feynman` | Skill, and rules in `~/.feynman/agent/AGENTS.md` |
| Pi Roam | `pi-roam` | Skill, and rules in `~/.config/pi/AGENTS.md` |
| Grok Build CLI | `grok` | Hooks, skill, and rules in `~/.grok/AGENTS.md` |
| Google Antigravity | `antigravity` | Hook, skill, and rules in `~/.gemini/config/AGENTS.md` |
| ZCode | `zcode` | Hook, skill, and rules in `~/.zcode/AGENTS.md` |
| Cursor | `cursor` | Hook and skill in `~/.cursor/` |
| Hermes Agent | `hermes` | Skill, and rules in `~/.hermes/SOUL.md` |
| OpenClaw | `openclaw` | Skill, and rules in the workspace `SOUL.md` |
| Cline | `cline` | Skill, and rules in `~/.cline/CLINE.md` |
| oh-my-pi | `omp` | Skill, and rules in `~/.omp/agent/AGENTS.md` |
| Prime Agent | `prime` | Skill, and rules in `~/.prime/agent/AGENTS.md` |
| dsh | `dsh` | Skill, and rules in `~/.dsh/AGENTS.md` |
| Mistral Vibe | `mistral` | Skill, and rules in `~/.vibe/AGENTS.md` |
| Lite Agent | `lite-agent` | Skill, and rules in `~/.lite-agent/AGENTS.md` |
| A0 Lite | `a0lite` | Skill, and rules in `~/.a0lite/config/.a0lite/AGENTS.md` |
| GitHub Copilot | `copilot` | Hook, skill, and rules in `~/.copilot/copilot-instructions.md` |
| Continue | `continue` | Hook, skill, and rules in `~/.continue/rules/tldr.md` |
| Kilo Code | `kilo` | Skill, and rules in `~/.config/kilo/AGENTS.md` |
| Roo Code | `roo` | Skill, and rules in `~/.roo/rules/tldr.md` |
| Augment Code | `augment` | Skill, and rules in `~/.augment/rules/tldr.md` |
| Sourcegraph Amp | `amp` | Skill, and rules in `~/.config/amp/AGENTS.md` |
| IBM Bob | `bob` | Hook, skill, and rules in `~/.bob/rules/tldr.md` |
| Crush | `crush` | Skill, and rules in `~/.config/crush/CRUSH.md` |
| Devin (terminal) | `devin` | Hook, skill, and rules in `~/.config/devin/AGENTS.md` |
| Droid (Factory) | `droid` | Hook, skill, and rules in `~/.factory/AGENTS.md` |
| ForgeCode | `forgecode` | Skill, and rules in `~/.forge/AGENTS.md` |
| Block Goose | `goose` | Skill, and rules in `~/.config/goose/AGENTS.md` |
| iFlow CLI | `iflow` | Skill, and rules in `~/.iflow/IFLOW.md` |
| Kiro CLI | `kiro` | Skill, and rules in `~/.kiro/steering/tldr.md` |
| Qwen Code | `qwen` | Hook, skill, and rules in `~/.qwen/QWEN.md` |
| Atlassian Rovo Dev | `rovodev` | Skill, and rules in `~/.rovodev/AGENTS.md` |
| Tabnine CLI | `tabnine` | Skill, and rules in `~/.tabnine/agent/TABNINE.md` |
| Trae | `trae` | Hook, skill, and rules in `~/.trae/user_rules` |
| Warp | `warp` | Skill, and rules in `~/.agents/AGENTS.md` |
| JetBrains Junie | `junie` | Skill, and rules in `~/.junie/AGENTS.md` |
| Qoder | `qoder` | Hook, skill, and rules in `~/.qoder/AGENTS.md` |

A few agents need a note:

- **Codex** ignores new hooks until you trust them. Run `/hooks` in Codex once and approve the TLDR ones. Use `$tldr` there instead of `/tldr`.
- **Cursor, Antigravity, ZCode and Copilot** run the hook only when a chat starts. `/tldr ultra` still changes the level, through the skill.
- **Pi-Bolt** uses the same folder as Pi, so `pi` covers both.
- **Feynman and Pi Roam** bundle Pi's runtime but read different folders: `~/.feynman/agent` and `~/.config/pi`.
- **Goose and Warp** share the skills folder `~/.agents/skills`; Warp also reads `~/.agents/AGENTS.md`.

### On when you type `/tldr`

These agents have no user-level rules file the installer can write, or their rule paths are not verified, so they get the skill through [`npx skills`](https://github.com/vercel-labs/skills). Type `/tldr` once in each chat, or [turn it on for every chat by hand](#turn-tldr-on-for-every-chat-by-hand).

| Agent | Id |
|---|---|
| Aider Desk | `aider-desk` |
| OpenHands | `openhands` |
| Replit Agent | `replit` |
| Windsurf | `windsurf` |

For an agent that is not listed, paste [`TLDR.md`](../TLDR.md) into its system prompt or rules file.

## Installer options

Put options after `--` when you use `npx`, for example `npx --allow-git=root -y github:0p9b/TLDR -- --dry-run`.

| Option | What it does |
|---|---|
| `--only <id,...>` | Installs or uninstalls only the named agents |
| `--dry-run` | Prints what would happen and changes nothing |
| `--force` | Reinstalls what is already there. **It overwrites TLDR files that you edited.** |
| `--no-hooks` | Skips the session hooks. `--minimal` does the same. |
| `--hooks-only` | Installs or removes only the Claude Code hooks, and leaves the plugin as it is |
| `--with-statusline` | Adds a `[TLDR]` badge to the Claude Code status line |
| `--skip-skills` | Does not run the generic `npx skills` step when no agent is found |
| `--config-dir <path>` | Uses another Claude Code folder. The default is `$CLAUDE_CONFIG_DIR`, then `~/.claude`. |
| `--non-interactive` | Never asks a question |
| `--list` | Prints every agent, whether TLDR is on from the first message or needs `/tldr`, and how it is detected |
| `config default <level>` | Sets the default level in your user config and updates the TLDR rules block in installed rules files (`off` removes it). Add `--dry-run` to see the changes first |
| `doctor` | Runs the installed hooks, the Pi extension, the opencode plugin and the Claude plugin hooks, and checks the installed files. Read-only; exits 1 on a failed check |

`--all` is the same as the default. Run `node bin/install.js --help` for the full list.

## Set the default level

A new chat starts at `ultra` unless you choose another level. TLDR uses the first valid setting in this order:

1. The `TLDR_DEFAULT_MODE` environment variable.
2. `.tldr/config.json` or `.tldr.json` in the current folder or the nearest folder above it. In the same folder, `.tldr/config.json` takes precedence. Commit it to give a repository its own default.
3. Your own config file: `~/.config/tldr/config.json`, or `%APPDATA%\tldr\config.json` on Windows. If `XDG_CONFIG_HOME` is set, TLDR looks in `$XDG_CONFIG_HOME/tldr/` instead.

Both files have the same content:

```json
{ "defaultMode": "full" }
```

To write your own config file, run:

```bash
npx --allow-git=root -y github:0p9b/TLDR -- config default full
```

It keeps any other keys in the file. `status` prints the level in effect and where it came from.

Use a string: `off`, `lite`, `full` or `ultra`. Invalid settings are skipped. For example, if `.tldr/config.json` is malformed, TLDR tries `.tldr.json` in the same folder before searching parent folders. Set `TLDR_DEBUG=1` to see skipped settings on stderr.

Agents with a hook, plugin or extension that sets the level follow this setting: Claude Code, Codex, Grok, Cursor, Antigravity, ZCode, Copilot, Devin, Qoder, Qwen, Droid, Trae, Bob, Continue, opencode and Pi. Agents that use only the bundled prompt or skill default to `ultra`.

`config default` also rewrites the TLDR block (or standalone rule file) in the rules files of every installed agent that has one, so agents without hooks start at the new default. With `off` it removes the block. Agents with neither a hook nor a rules file, such as Gemini and the `npx skills` agents, keep the text they were installed with. Running it from a clone is needed for this; from `npx`, run `tldr update` afterwards or reinstall with `-- --only <id> --force`.

With `off`, new chats start without TLDR. In agents that track prompts, `/tldr` (`$tldr` in Codex) or “Can you activate TLDR?” uses your configured level, or `ultra` if it is `off`. This does not change the next chat. A leading command such as `/tldr lite` takes precedence over the rest of the message. Quoted examples and questions like “How do I activate TLDR?” do not switch levels.

## Turn TLDR on for every chat by hand

An agent that gets only the skill can still start every chat with TLDR. Copy the rules into your repository from a clone of TLDR:

| Agent | Copy [`src/rules/tldr-activate.md`](../src/rules/tldr-activate.md) to |
|---|---|
| Windsurf | `.windsurf/rules/tldr.md` |
| Any agent that reads `AGENTS.md` | The end of `AGENTS.md` |

If the file already exists, add the rules at the end.

### Use only your home instructions in Pi

If your Pi, Pi-Bolt, Feynman or Pi Roam setup reads `~/AGENTS.md`, put the full contents of `src/rules/tldr-activate.md` between `<!-- tldr:begin fleet-default -->` and `<!-- tldr:end fleet-default -->` in that file. The block must match the current ruleset; a level marker alone is not enough. The installer then uses your home rules without creating or editing the agent's local rules file (`~/.pi/agent/AGENTS.md`, `~/.feynman/agent/AGENTS.md` or `~/.config/pi/AGENTS.md`). It still installs the skill and extension. If you already have a local rules file, preserve any unique rules before archiving it. The full installer never edits the home file. The current prompt-only installer also skips both Pi instruction paths when it finds this complete block.

## Check the install

1. Run `status`. It changes nothing.

	```bash
	npx --allow-git=root -y github:0p9b/TLDR -- status
	```

	It lists each agent that has TLDR, whether it is current, and the agents that don't have TLDR yet.

2. Start a new chat and ask "What are closures in JavaScript?" At `ultra`, TLDR asks for a verdict-first fragment.

3. Type `/tldr full` and ask again. TLDR now asks for up to two sentences or fragments.

Each chat keeps its own level, so a change in one chat does not affect another. A resumed chat keeps its level. Claude Code stores the levels in `~/.claude/.tldr-sessions/`, and the last level used in any chat in `~/.claude/.tldr-active`.

## Update

```bash
npx --allow-git=root -y github:0p9b/TLDR -- update
```

The command keeps a copy of TLDR in `~/.tldr/src`, brings it to the latest version, and reinstalls every agent it installed before with the same options. Inside a clone, `node bin/install.js update` updates that clone instead.

| Option | What it does |
|---|---|
| `update --check` | Says whether there is a newer version |
| `update --dry-run` | Prints the plan |
| `update --ref v0.25.0` | Installs that tag or branch |
| `update --force` | **Discards local changes in the TLDR clone** when it cannot fast-forward |

If you edited a TLDR file, the installer keeps your version and tells you its name. To replace it, install with `--force`.

## Uninstall

```bash
npx --allow-git=root -y github:0p9b/TLDR -- uninstall
```

To remove it from one agent, add `--only <id>`.

It removes the plugins, extensions, hooks, skills, rules blocks and level files that TLDR installed. It removes TLDR's own folders with any edits you made inside them.

It keeps:

- Your own text in every rules and settings file.
- Your `tldr/config.json`.
- `~/.tldr/src`, if you used `update`. You can delete that folder.
- A skill you added yourself with `npx skills add`. Remove it with `npx skills remove tldr -g`.

## Troubleshooting

### An agent is missing from `status`

The installer did not detect it, most often because its command is not on your `PATH`. Run the installer with `-- --list` to see how each agent is detected. To install anyway, name the agent with `--only <id>`.

### The replies are still long

1. Run `tldr doctor`. It runs each installed hook, plugin and extension and checks that it prints the rules, checks that installed rules files match the default level, and exits 1 when a check fails. It changes nothing.
2. Start a new chat. Hooks run when a chat starts.
3. Type `/tldr full`. If that works, check that your [default level](#set-the-default-level) is not `off`.
4. In Codex, run `/hooks` and trust the TLDR hooks.
5. Run the installer again with `-- --only <id> --force`. This overwrites TLDR files that you edited.

### npm says `EALLOWGIT`

npm 12 refuses packages from GitHub unless you allow them. Add the flag: `npx --allow-git=root -y github:0p9b/TLDR`.

### The install fails on Windows

Use `install.ps1`, not `install.sh`. If PowerShell blocks the script, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`. This turns off script checks for the current window only. The [Windows fallback](install-windows.md) has more.

### A settings file looks wrong

The installer changes only its own entries, and it does not touch a file it cannot parse. It saves your original beside the file as `.bak` the first time it changes it, for example `~/.claude/settings.json.bak`. If the file had comments, the copy that has them ends in `.jsonc.bak`.

### A symlinked rules file became a regular file

The installer replaces the link with a regular file that has the same text and the TLDR block. The file that the link pointed to does not change. If you keep dotfiles in a repository, add the block there and link it again.

### You are not allowed to install hooks

Run the installer with `-- --no-hooks`, or [add the rules by hand](#turn-tldr-on-for-every-chat-by-hand).

### `npx skills` rejects an agent name

The agent was renamed or removed in [vercel-labs/skills](https://github.com/vercel-labs/skills). [Open an issue](https://github.com/0p9b/TLDR/issues/new/choose) so we can update the list.

### Something else

[Open an issue](https://github.com/0p9b/TLDR/issues/new/choose) and paste the output of `status`.

## What the installer writes and downloads

It writes to these places:

- The folder of each agent it installs for, as listed under [Supported agents](#supported-agents).
- `~/.tldr/install.json`, the record of what it installed. `status`, `update` and `uninstall` read it.
- `~/.tldr/src`, only when you run `update`.

After the install, TLDR makes no network requests. During an install or update, these parts download something:

- `npx` gets TLDR from GitHub, and `update` runs `git`.
- `claude plugin`, `gemini extensions` and `npx skills` download from their own sources.
- A script piped from the web downloads its files from GitHub.

The [security policy](../.github/SECURITY.md#privacy) has the full statement.
