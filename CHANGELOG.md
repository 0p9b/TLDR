# Changelog

The installer, hooks, plugins and rules. The format follows [Keep a Changelog](https://keepachangelog.com/en/2.0.0/), and versions follow [Semantic Versioning](https://semver.org/). Releases up to v0.21.0 are described on the [releases page](https://github.com/0p9b/TLDR/releases) and in the git tags. Older prompt versions and their benchmarks are in [`data/changelog.md`](data/changelog.md).

## [Unreleased]

### Changed

- Tightened `ultra` to a single-line, 1–2 bare-fragment cap (6-word single-fact target, banning second paragraphs, lists, unasked code blocks, parentheticals, examples and tips), capped safety warnings to one short sentence, removed the 150-word `TLDR:` footer from all levels, and added tool-call narration suppression to all levels and per-turn reminders. Measured on 2026-12-30: Sonnet 5.5 dropped to 83 output tokens (−79% vs "Answer concisely.", −39% non-detail reply tokens vs prior `ultra`, 97% correct, 12/12 safety); Haiku 5.5 dropped to 111 output tokens (−73%, −50% non-detail reply tokens, 11/12 safety, 81% correct — use `full` on small models for higher completeness).
- Antigravity `PreInvocation` (`src/hooks/tldr-activate.js`) now routes turn 2+ (`invocationNum > 1`) through `session.prompt` using `lastUserInput`, sending the short reminder and supporting live `/tldr <level>` and `stop tldr` switches instead of re-injecting the full rules every turn.
- `session.system()` (`src/hooks/tldr-session.js`, used by opencode and Pi) now appends the short `reminder(level)` even when `AGENTS.md` already carries the full block, reducing top-of-prompt decay in long chats.

### Fixed

- `tldr status` and `tldr doctor` now verify the installed `SKILL.md` file on disk for recorded `npx skills` agents with a global skills folder (`windsurf`, `openhands`, `aider-desk`), keep project-only `replit` passing when recorded, and ignore unrecorded agents when `~/.agents/skills/tldr/SKILL.md` is present from another agent.

## [0.25.0] - 2026-12-29

### Added

- `tldr doctor` runs the Pi extension, the opencode plugin (v1 and v2) and the Claude plugin hooks in a child process with a temporary config dir, so a broken installed module fails instead of reporting "not executed".
- `TLDR_DEBUG=1` makes the hook input reader print the payload's key names (never values) to stderr, and `TLDR_DEBUG_FILE=<path>` appends the same line to a file for agents that swallow hook stderr, to check which hook agents send a session id.
- `evals/eval.py run --mode agentic`: 4 tool-using tasks in `evals/tasks/` against a fixture repo, with script checks and judge facts, `tool_calls` counted from `stream-json`, and a `--dry-run` estimate. Not yet run.
- `tldr config default <level>` sets the default level in your user config, keeping any other keys there. `tldr status` shows the default level in effect and where it came from.
- `tldr doctor` runs each installed hook with `{}` on stdin and checks that it prints the TLDR rules, reports the installed files, and exits 1 on a failed check. Read-only. It names the Codex `/hooks` trust step when Codex hooks do not fire.
- `tldr --list` has an ACTIVATION column: `first message` for the 41 agents that get always-on rules, `/tldr` for the 4 skill-only agents that need a session command.
- Feynman (`--only feynman`) and Pi Roam (`--only pi-roam`): native rules and the `tldr` skill, for 45 agents in total.
- Native always-on rules and the `tldr` skill for 21 more agents that were skill-only: Copilot, Continue, Kilo, Roo, Augment, Amp, Bob, Crush, Devin, Droid, ForgeCode, Goose, iFlow, Kiro, Qwen, Rovo Dev, Tabnine, Trae, Warp, Junie and Qoder. Continue, Roo, Augment, Bob and Kiro get a standalone rule file (`rulesMode: 'file'`); Kilo, Goose and Warp use their own skills folder (`skillsDir`); Warp reads `~/.agents/AGENTS.md`.
- Session hooks for Copilot, Devin, Qoder, Qwen, Droid, Trae, Bob and Continue (`claude-json`, `qwen`, `trae`, `droid`, `copilot` styles in `agent-hooks.js`; `hook-specific` and `copilot` envelopes in `tldr-activate.js`).
- The documented `file:` detection clause now works in `providers.js`.

### Changed

- `tldr config default <level>` now also rewrites the TLDR block (or standalone rule file) in installed agents' rules files, and removes it at `off`. Running it outside a clone says so instead of silently skipping.
- Removed the dead `soft` provider flag from the installer.
- The rules are shorter: `TLDR.md` is 1,175 bytes instead of 1,380, and the `ultra` rules add about 430 input tokens per request instead of 490. Measured on Haiku 5.5 and Sonnet 5.5: replies are 69% and 75% shorter than "Answer concisely.", 92% and 100% correct, and safety warnings are kept as often or more often.
- Grok, oh-my-pi, Prime Agent, Qoder, Rovo Dev and Tabnine are detected by an app-owned file or folder as well as their binary. Copilot, Junie and Qoder are no longer `soft`; every agent has a probe.
- New chats and bundled rules default to `ultra`. Existing configuration and per-chat level choices still take precedence.
- `ultra` replies are capped at two short fragments by default, plus any safety warning, with no code, alternatives or edge cases unless asked. It had no length limit before, so replies could run longer than at `full`.
- The `tldr` skill has a shorter description, and its trigger phrases moved into a "When to use" section.

### Fixed

- With the default set to `off`, installed rules files no longer keep the always-on TLDR block. `tldr doctor` now fails when a rules file is still on (or at another level than the default).
- `tldr-statusline.sh` and `.ps1` find the level of chats whose session id is hashed (ids outside `[A-Za-z0-9_-]{1,64}`) instead of always showing the last level.
- `evals/eval.py report` shows a separate row for each distinct rules text used under one arm name, labelled `arm@<digest>`, instead of merging them.
- `evals/eval.py report` with no run names reads every run under `evals/runs/` instead of looking only for `main`.
- The README says TLDR is on from the first message in 41 agents, not 20.
- `status` no longer reports Warp or Goose as installed from the shared `~/.agents/skills` folder when only the other agent is installed.
- `npm test` ignores `HERMES_HOME`. Run from a Hermes shell, the installer tests could remove TLDR from the real Hermes home.
- The full and prompt-only installers no longer create a second Pi rules file when `~/AGENTS.md` contains an explicit fleet TLDR block.
- Pi and Pi-Bolt: the rules are added as a prompt section and no longer replace the whole system prompt. Replacing it discarded the sections that other extensions set, so an extension that shortens the skill list had no effect while TLDR was on. On a Pi without prompt sections the rules are appended as before.
- With the default set to `off`, `/tldr`, `$tldr` and direct requests to turn TLDR on now select `ultra` for this chat only.
- Questions about switching, quoted examples and typos like `tldr mode ful` no longer change levels. A leading command such as `/tldr lite` wins over the rest of the message.
- Invalid settings no longer hide a valid default in another file or parent folder. Set `TLDR_DEBUG=1` to see which settings TLDR skipped.
- `docs/index.html` and `docs/HONEST-NUMBERS.md` now state that the benchmark used `full` instead of calling it the default level, and the website no longer quotes an outdated prompt byte size.
- The website demo now starts at `ultra`, and `skills/tldr/README.md` marks `ultra` as the default.
- `evals/eval.py` uses the ruleset's default level for the `rules` arm instead of hardcoding `full`.
- The full and prompt-only installers now require the complete fleet TLDR block in `~/AGENTS.md`, not just its level marker, before reusing Pi's home rules.

## [0.24.0] - 2026-12-19

### Removed

- The levels are now only `off`, `lite`, `full` and `ultra`. A chat or a config file that still names another level uses the default one.

### Changed

- The README, the install guide, the Windows page and the contributing guide are rewritten and shorter. The install guide lists all 43 agents with their ids and says which ones use TLDR from the first message.
- `--help` shows the `npx` form of each command, and says that `--all` is the default.
- The bug report form asks for your agent, your system and the output of `status`.

### Fixed

- `npx --allow-git=root -y github:0p9b/TLDR -- update` works when your home folder is inside a git repository. It used to take that repository for a TLDR clone.

## [0.23.1] - 2026-12-19

The installer, hooks, plugins and rules work as in 0.23.0.

### Changed

- The [website](https://0p9b.github.io/TLDR/) has a new design, with a sign that shows a sample reply at each level. The page is about half the size: 77 KiB on desktop and 68 KiB on phones.

## [0.23.0] - 2026-12-19

### Added

- opencode v2: the plugin loads, switches levels and keeps them, as it does on v1.
- Lite Agent and A0 Lite: always-on rules and the `tldr` skill (`--only lite-agent`, `--only a0lite`).
- Pi-Bolt is detected and installed as Pi.

### Changed

- Mistral Vibe gets always-on rules in `~/.vibe/AGENTS.md`, and is detected by its `vibe` command. It used to get only the skill.

### Fixed

- Codex: `$tldr ultra` and a plain `tldr ultra` change the level. Codex rejects `/tldr`, so its hook never saw a level and kept reminding the model of the old one.
- `tldr mode ultra` sets that level. It used to set the default one.
- `tldr install --only claude` updates an out-of-date plugin, as `tldr status` says. It used to skip it.
- `install.sh` no longer marks the command files it wrote with `✗`.
- `tldr status` reports hooks that were installed but are missing. It used to say "up to date", for example when a broken `hooks.json` had stopped the install from adding them.
- Install and uninstall keep the permissions of your own files. They used to reset rules files to `0644` and tighten some config files to `0600`.

## [0.22.0] - 2026-12-18

### Added

- `tldr status` shows where TLDR is installed, and whether each copy is current or edited.
- The installer records what it installed, with file hashes, in `~/.tldr/install.json`. Status, update and uninstall read it.
- `--hooks-only` installs or removes the Claude Code hooks without touching the plugin.
- `evals/eval.py` measures reply length, thinking, cost and correctness against `Answer concisely.`
- `scripts/build-rules.js` generates every file that carries the rules from `src/hooks/tldr-ruleset.js`. The tests fail when a copy is out of date.
- `GLOSSARY.md` defines the project's terms.

### Changed

- The rules are shorter and rewritten. The default is at most two short sentences or fragments, and safety warnings are never cut.
- Only a reply of more than about 150 words ends with a `TLDR:` line.
- Each chat keeps its own level when it is resumed or compacted. New chats start at the default level. Claude Code, the agents with session hooks, opencode and Pi behave the same.
- `tldr update` repeats the options of the first install, and leaves a TLDR file you edited as it is. Use `--force` on an install to overwrite it.
- Claude Code hook scripts live in `hooks/tldr/`. Install moves the ones older versions put straight into `hooks/`.
- The scripts in `src/hooks/` (`install`, `tldr-install`, `uninstall`) forward to `bin/install.js --hooks-only`. Without a clone they run a pinned version.
- The statusline badge is opt-in with `--with-statusline`.

### Removed

- The TLDR crew agents, and the stats, commit, review, compress, init and shrink features. Install, update and uninstall delete the files they left, unless you edited them.
- `evals/llm_run.py` and `evals/measure.py`, replaced by `evals/eval.py`.

### Fixed

- The Hermes installer no longer deletes your own text in `SOUL.md`.
- The Claude Code installer no longer overwrites your own `hooks/package.json`.
- `--uninstall --only <agent>` removes only that agent.
- `/tldr <level>` sends that level's rules at once, not a generic reminder.
- `stop tldr` stays in force after a chat is compacted. Text that only mentions stopping TLDR no longer turns it off.
- `tldr update` tries a failed reinstall again on the next run. Its first run no longer skips the reinstall.
- The install commands work on npm 12, which refuses packages from GitHub by default. The `npx` command now has `--allow-git=root`; the piped scripts download a tarball.
- `npx` installs for Hermes work. The package left out `TLDR.md`.
- Piping the installer's output into a command that stops reading, such as `head`, no longer crashes it.
- Comments and formatting in JSON and JSONC config files are kept.

[Unreleased]: https://github.com/0p9b/TLDR/compare/v0.24.0...main
[0.24.0]: https://github.com/0p9b/TLDR/compare/v0.23.1...v0.24.0
[0.23.1]: https://github.com/0p9b/TLDR/compare/v0.23.0...v0.23.1
[0.23.0]: https://github.com/0p9b/TLDR/compare/v0.22.0...v0.23.0
[0.22.0]: https://github.com/0p9b/TLDR/compare/v0.21.0...v0.22.0
