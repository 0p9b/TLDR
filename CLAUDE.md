# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

# TLDR maintainer guide

## Product

TLDR makes AI coding agents answer in compressed, verdict-first prose while preserving tool use, code, paths, safety, and technical accuracy.

Public repo: `https://github.com/0p9b/TLDR`

Tagline: **Verdict first. Filler never.**

## Source layout

```text
TLDR/
├── src/hooks/tldr-ruleset.js       # the rules, for every level: the only place to edit the wording
├── scripts/build-rules.js          # writes the rules into every file that carries them
├── TLDR.md                         # canonical prompt (generated)
├── commands/                       # slash-command TOML/Markdown (generated)
├── skills/                         # the tldr skill (SKILL.md generated)
├── bin/install.js                  # full multi-agent installer
├── bin/lib/                        # installer modules (see below)
├── install.sh                      # lightweight prompt-only copier
├── install-full.sh / install.ps1   # full-installer shims
├── src/hooks/                      # session hooks and statusline
├── src/plugins/tldr-opencode/      # opencode native plugin source
├── src/plugins/tldr-pi/            # Pi Coding Agent extension source
├── evals/                          # eval.py: reply length and correctness against real models
├── docs/assets/                    # mascot/social/favicon assets
└── tests/                          # installer + safety + smoke tests
```

## Edit rules

- Edit source first: `src/**`, `bin/**`, `scripts/**`. Terms are defined in `GLOSSARY.md`.
- To change the wording of the rules, edit `src/hooks/tldr-ruleset.js`, run `node scripts/build-rules.js`, and check it with the evals before shipping (`evals/README.md`). Never hand-edit the generated files.
- After editing anything in `src/hooks/`, regenerate `src/hooks/checksums.sha256` for the files in `HOOK_FILES`.
- Run `python3 tests/verify_repo.py` before any commit touching skills, agents, hooks, plugins, or installer code.
- Do not add legacy package names, legacy hook markers, or legacy skill paths to shipped code/docs.
- Historical lineage belongs in `docs/legal/ATTRIBUTION.md`, `docs/legal/THIRD_PARTY_NOTICES.md`, or `data/**`, not in install paths or public commands.

## Install paths

| Path | Purpose |
|---|---|
| `bash install.sh` | prompt-only local/global copier |
| `npx --allow-git=root -y github:0p9b/TLDR -- --all` | full multi-agent installer |
| `bash install-full.sh -- --all` | shell shim to full installer |
| `pwsh install.ps1 -- --all` | PowerShell shim to full installer |
| `node bin/install.js --list` | provider matrix |

Supported full-installer providers include Claude, Gemini, Codex, Pi Coding Agent, Feynman, Pi Roam, Grok Build CLI, oh-my-pi, Cursor, Windsurf, Cline, Continue, Kilo, Roo, Augment, opencode, OpenClaw, Hermes Agent, Copilot, Aider Desk, Amp, Bob, Crush, Devin, Droid/Factory, ForgeCode, Goose, iFlow, Kiro, Mistral, OpenHands, Qwen, Rovo Dev, Tabnine, Trae, Warp, Replit, Junie, Qoder, Antigravity, Prime Agent, dsh, ZCode, Lite Agent, and A0 Lite (45 total; `node bin/install.js --list`).

Native (no-npx, self-contained) providers install a fenced always-on TLDR ruleset into the agent's global instruction file plus the auto-discovered `tldr` skill (the single `SKILL_DIRS` entry) under `<dir>/skills/`: Claude (plugin + hooks), opencode (`~/.config/opencode/AGENTS.md` + plugin), Hermes (`~/.hermes/SOUL.md`), OpenClaw (workspace `SOUL.md`), **Codex** (`~/.codex/AGENTS.md`), **Pi** (`~/.pi/agent/AGENTS.md`), **Feynman** (`~/.feynman/agent/AGENTS.md`), **Pi Roam** (`~/.config/pi/AGENTS.md`), **Grok** (`~/.grok/AGENTS.md`), **oh-my-pi** (`~/.omp/agent/AGENTS.md`; default agent dir, profile-scoped to `~/.omp/profiles/<name>/agent` when `OMP_PROFILE`/`PI_PROFILE` is set), **Antigravity** (`~/.gemini/config/AGENTS.md`), **Cline** (`~/.cline/CLINE.md`), **Prime Agent** (`~/.prime/agent/AGENTS.md`), **dsh** (`~/.dsh/AGENTS.md`), **ZCode** (`~/.zcode/AGENTS.md`), **Mistral Vibe** (`~/.vibe/AGENTS.md`), **Lite Agent** (`~/.lite-agent/AGENTS.md`), **A0 Lite** (`~/.a0lite/config/.a0lite/AGENTS.md`), **Copilot** (`~/.copilot/copilot-instructions.md`), **Amp** (`~/.config/amp/AGENTS.md`), **Crush** (`~/.config/crush/CRUSH.md`), **Devin** (`~/.config/devin/AGENTS.md`), **Droid** (`~/.factory/AGENTS.md`), **ForgeCode** (`~/.forge/AGENTS.md`), **Goose** (`~/.config/goose/AGENTS.md`), **iFlow** (`~/.iflow/IFLOW.md`), **Qwen** (`~/.qwen/QWEN.md`), **Rovo Dev** (`~/.rovodev/AGENTS.md`), **Tabnine** (`~/.tabnine/agent/TABNINE.md`), **Trae** (`~/.trae/user_rules`), **Warp** (`~/.agents/AGENTS.md`), **Junie** (`~/.junie/AGENTS.md`) and **Qoder** (`~/.qoder/AGENTS.md`). **Continue** (`~/.continue/rules/tldr.md`), **Roo** (`~/.roo/rules/tldr.md`), **Augment** (`~/.augment/rules/tldr.md`), **Bob** (`~/.bob/rules/tldr.md`) and **Kiro** (`~/.kiro/steering/tldr.md`) load every file in a rules folder, so `rulesMode: 'file'` writes a standalone file TLDR owns and removes on uninstall. **Kilo** (`~/.config/kilo/AGENTS.md`) reads skills from `~/.kilo/skills`; **Goose** and **Warp** use the shared `~/.agents/skills` (`skillsDir`). Pi also covers Pi-Bolt, which uses the same folder. **Cursor** installs the native skill suite to `~/.cursor/skills/` but `cursor-agent` has no global rules file, so its always-on activates per-session (`/tldr`). The remaining agents (Aider Desk, OpenHands, Replit Agent, Windsurf) install via `npx skills add 0p9b/TLDR -a <profile> -s '*' -g` (scoped to that agent, user-global).

A native entry may set `env` (dsh: `DSH_HOME`) to relocate its dir; `nativeDir()` in `install-native.js` resolves it for install and uninstall. `rules` may be absolute or `$HOME`-prefixed (Warp), `skillsDir` relocates skills, and `rulesMode: 'file'` is the standalone-rule-file mode. No provider is `soft` any more: every one has a command, file or dir probe.

Native provider config is data-driven: a provider gets a `native: { dir, rules, skills }` entry (set `rules: null` for a skill-only agent like cursor) and `installNativeAgentsMd` / the uninstall loop handle it — no new code per agent.

## Hook/statusline stack

The files live in `src/hooks/`; `src/hooks/README.md` describes each one.

- `tldr-ruleset.js` — `render({form, level})` gives the rules text for a form (hook rules, prompt, block, skill, command) and level.
- `tldr-session.js` — the level of each chat and what to tell the model. The Claude-style hooks, the opencode plugin and the Pi extension all go through it, so a chat behaves the same everywhere.
- `tldr-activate.js` / `tldr-mode-tracker.js` — the chat-start and prompt hooks. Thin: read the input, ask the session module, print.
- `tldr-config.js` — default level, level parsing, symlink-safe flag I/O.
- `tldr-statusline.sh` / `.ps1` — `[TLDR]` badge, opt-in with `--with-statusline`.

Each chat's level is in `<config dir>/.tldr-sessions/<chat id>`. `.tldr-active` is the last level used in any chat. New chats start at the default level; resumed and compacted ones keep theirs.

## Installer modules (`bin/lib/`)

`bin/install.js` only parses arguments. `dispatch.js` runs install, uninstall and status over the agents; each kind of agent is one adapter with `dirs`, `install`, `uninstall` and `status`.

- `providers.js` — every agent: how to detect it and which adapter installs it. Adding an agent is one row.
- `manifest.js` — the shipped artifact lists and the pinned version for detached installs. Edit lists here only.
- `install-claude.js` (Claude, Gemini), `install-native.js` (data-driven native agents, Pi extension), `install-opencode.js`, `install-hermes.js`, `openclaw.js`, `install-skills.js` (`npx skills` agents) — the adapters.
- `claude-hooks.js` / `agent-hooks.js` — hook entries for Claude's `settings.json`, and for the other agents by `STYLES` (`claude`, `claude-json`, `qwen`, `trae`, `droid`, `copilot`, `cursor`, `antigravity`, `zcode`). `hook-scripts.js` copies the scripts.
- `record.js` — `~/.tldr/install.json`: what was installed where, with file hashes. Update, status and uninstall read it.
- `json-config.js` — every edit of a user's JSON or JSONC file. `rules-file.js` + `fenced.js` — the fenced block in a user's rules file. `owned-files.js` — our files a user may have edited.
- `io.js` — `realIO` / `dryIO`. Installers write through `ctx.io`, so dry-run prints `would <op> <path>` from the same code path. Don't add `if (opts.dryRun)` branches.
- `shipped-hashes.json` — hashes of released files, so an old unedited copy is recognized as ours.

`bin/lib` must load without `src/` next to it (detached installs), so require anything from `src/` lazily.

`tldr status` shows what is installed and whether it is current. `--hooks-only` installs or removes Claude's hooks without touching the plugin; the `src/hooks/{install,tldr-install,uninstall}.{sh,ps1}` scripts only forward to it.

The opencode plugin folder holds two entry points: `plugin.js` for v1 (named by a `plugin` entry in `opencode.json`) and `index.js` for v2 (found through `package.json`, no entry). `chats.js` is what they share. A config with a `plugins` array is v2.

dsh exposes a cordis mod/plugin API (profile `package.json` + `cordis.patch.yml`), not a JSON hook config, and ZCode's hooks need `hooks.enabled: true` (set by the installer), so dsh gets the always-on rules file plus skills only.

## Native-agent hooks

Codex, Cursor, Grok, Antigravity, ZCode, Copilot, Devin, Qoder, Qwen, Droid, Trae, Bob and Continue ship their own hook systems. `bin/lib/agent-hooks.js`
builds each schema; `install-native.js` copies the hook scripts to `<dir>/hooks/tldr/` and
merges entries into the agent's config. Claude's own scripts live in the same place.

| Agent | File | Event | Envelope |
|---|---|---|---|
| codex | `~/.codex/hooks.json` | `SessionStart` + `UserPromptSubmit` | raw stdout (Claude-shaped) |
| grok | `~/.grok/hooks/tldr.json` | `SessionStart` + `UserPromptSubmit` | raw stdout (Claude-shaped) |
| cursor | `~/.cursor/hooks.json` | `sessionStart` | `{"additional_context": ...}` |
| antigravity | `~/.gemini/config/hooks.json` | `PreInvocation` | `{"injectSteps":[{"ephemeralMessage":...}]}` |
| zcode | `~/.zcode/cli/config.json` (`hooks.events`) | `SessionStart` | `{"additional_context": ...}` |
| copilot | `~/.copilot/hooks/tldr.json` | `sessionStart` | `{"additionalContext": ...}` |
| devin | `~/.config/devin/config.json` | `SessionStart` + `UserPromptSubmit` | `hookSpecificOutput.additionalContext` |
| qoder | `~/.qoder/settings.json` | `SessionStart` + `UserPromptSubmit` | `hookSpecificOutput.additionalContext` |
| qwen | `~/.qwen/settings.json` | `SessionStart` + `UserPromptSubmit` | `hookSpecificOutput.additionalContext` (timeout in ms) |
| droid | `~/.factory/hooks.json` (root event map) | `SessionStart` + `UserPromptSubmit` | `hookSpecificOutput.additionalContext` |
| trae | `~/.trae/hooks.json` (`version: 1`) | `SessionStart` + `UserPromptSubmit` | `hookSpecificOutput.additionalContext` |
| bob | `~/.bob/settings/settings.json` | `SessionStart` + `UserPromptSubmit` | raw stdout (Claude-shaped) |
| continue | `~/.continue/settings.json` | `SessionStart` + `UserPromptSubmit` | raw stdout (Claude-shaped) |

Pi has no JSON hook config — extensions are JS modules declared by a package
manifest (`pi.extensions`). `src/plugins/tldr-pi/` installs to
`~/.pi/agent/extensions/tldr/` and is registered by shelling out to
`pi install <dir>` (and `pi remove` on uninstall) so Pi's `settings.json`
package list is never hand-edited. Injection is `before_agent_start`, which sets
`event.systemPromptOptions.sections.tldr` and returns nothing, so sections that
other extensions set survive. On a Pi without `systemPromptOptions` the handler
returns `{ systemPrompt }` with the rules appended.

Cursor, Antigravity, ZCode and Copilot only have a chat-start hook, so switching levels mid-chat there
relies on the `/tldr` skill.

`tldr-activate.js` picks the envelope from `--format=`; both hook scripts take
`--config-dir=` so each agent keeps its own levels. Merging is by
command marker, so re-running is idempotent and never drops another tool's hooks.
Codex skips untrusted hooks until the user runs `/hooks`.

## Verification

Run full local gates:

```bash
npm test   # runs every suite: installer, JS, and Python gates
```

Single suites (`tests/run-all.mjs` globs `tests/installer/*.test.mjs`, `tests/test_*.js`, `tests/*.py`; new files are picked up automatically):

```bash
npm test -- --js-only                          # skip Python gates (CI Node matrix)
node --test tests/installer/native.test.mjs    # one installer suite
node tests/test_tldr_modes.js                  # one JS suite
python3 tests/verify_repo.py                   # repo/install-surface gate
python3 tests/check-doc-sync.py                # docs must match TLDR.md
```

`check-doc-sync.py` runs `build-rules.js --check`, checks that every form keeps the safety sentence, and compares the byte sizes of `TLDR.md` and `commands/tldr.md` with the docs.

`tests/lib/sandbox.mjs` gives installer tests a temporary `HOME`; never test against real agent folders. `tests/installer/round-trip.test.mjs` installs and uninstalls every file-based agent and fails on any leftover or lost byte. `AGENTS.md` / `GEMINI.md` only `@`-import the skill, so don't put content there. `tmp/` holds scratch test state; don't ship or edit it.

Installer smoke:

```bash
node bin/install.js --list
HOME=$(mktemp -d) XDG_CONFIG_HOME=$(mktemp -d) node bin/install.js --dry-run --all --non-interactive
```

## Public brand

Use owl/scroll/scissors mascot assets in `docs/assets/`. Avoid legacy rock/persona imagery in primary docs.

Tone: professional, terse, technical. No roleplay. No filler.
