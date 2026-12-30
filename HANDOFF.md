# HANDOFF

## Status

2026-12-18: the plan in `docs/plans/2026-12-18-make-tldr-deeper-and-measured.md` is released as `v0.22.0`. `v0.23.0` (2026-12-19) adds opencode v2, Vibe, Lite Agent, A0 Lite and Pi-Bolt. `v0.23.1` (2026-12-19) adds the new website. `v0.24.0` (2026-12-19) keeps only the levels `off`, `lite`, `full` and `ultra`, and has rewritten docs. `v0.25.0` (2026-12-29) ships the Unreleased changes below (`ultra` default, 21 native agents, `tldr doctor`, `config default`, statusline hashed ids, `TLDR_DEBUG`/`TLDR_DEBUG_FILE`, round-2 audit fixes and the agentic eval harness). TLDR is installed on both of the maintainer's Macs (`studio` and `air`).

Unreleased: `ultra` is the default for new chats and bundled rules. Existing level preferences still apply. `ultra` replies are capped at two short fragments by default, plus any safety warning. Pi and Pi-Bolt preserve a single `~/AGENTS.md` when it carries the explicit fleet TLDR block. The Pi extension still adds its rules as a section without replacing the system prompt. 21 formerly skill-only agents now get native rules and the skill (Continue, Roo, Augment, Bob and Kiro via `rulesMode: 'file'`; Kilo, Goose and Warp via `skillsDir`); eight of them also get hooks (`claude-json`, `qwen`, `trae`, `droid`, `copilot` styles). The `file:` detect clause works, and no provider is `soft` any more. `tldr config default <level>` sets the user default, `tldr status` shows the default level and its source, `tldr --list` shows each agent's activation kind, and `tldr doctor` runs the installed hooks read-only. `evals/eval.py report` keeps different rules texts under one arm name apart. The `ultra` level is measured and published, with the shorter wording from the `cand-d` comparison shipped (`TLDR.md` 1,175 bytes, about 430 added input tokens per request). See `CHANGELOG.md` and `docs/plans/2026-12-28-10x-followups.md`.

Bare commands now activate TLDR for one chat even when startup is `off`. The parser distinguishes direct requests from examples. Invalid defaults no longer hide valid settings.

In `v0.25.0` (2026-12-29), the six items of `docs/plans/2026-12-29-10x-audit-round-2.md`: `config default <level>` rewrites installed rules files and strips the block at `off`; `doctor` fails on a stale rules block and runs the Pi extension, opencode plugin and Claude plugin hooks; dead `soft` provider code is removed; the statusline resolves hashed session ids; `TLDR_DEBUG=1` / `TLDR_DEBUG_FILE` logs hook input key names only; `evals/eval.py run --mode agentic` is a spend-gated tool-use harness with 4 fixture tasks, not yet run. Live capture of hook payload keys is done for Claude Code, Codex, Copilot and Antigravity (`studio`); see the capture table under Verified.

Unreleased (2026-12-30): `tldr status` and `tldr doctor` check the global `SKILL.md` file on disk for recorded `npx skills` agents (`windsurf`, `openhands`, `aider-desk`), keep project-only `replit` passing when recorded, and ignore unrecorded agents when `~/.agents/skills/tldr/SKILL.md` exists from another agent. Prose-reduction 10x pass (`70f17ae`): tightened `ultra` to a single-line 1–2 bare-fragment cap (6-word single-fact target, banning second paragraphs, lists, unasked code blocks, parentheticals, examples and tips), capped `SAFETY` to one short sentence, removed the 150-word `TLDR:` footer from all levels, added tool-narration suppression across all levels and `reminder()`, updated Antigravity `PreInvocation` (`invocationNum > 1` routes through `session.prompt` with `lastUserInput`), and updated `session.system()` (opencode/Pi) to append `reminder(level)` even when `AGENTS.md` already holds `marker(level)`. All 10 agents refreshed and verified on both Macs (`studio`, `air`).

## Done

`CHANGELOG.md`, sections `0.22.0` to `0.25.0`, lists what changed.

- `3d589e5`: all of it.
- `a02e3e3`: install commands that work on npm 12.
- `4a95bbb`: `TLDR.md` is in the npm package, so Hermes and `status` work through `npx`.
- `21d6486`: `status` compares the Claude plugin by its files, and the first `tldr update` reinstalls.
- Tag `v0.22.0`: the release of the plan.
- `3f599e4`: `install.sh` no longer ends with false `✗` marks.
- `8275253`: opencode v2, Vibe, Lite Agent, A0 Lite and Pi-Bolt.
- `82ada8e`: `$tldr <level>` switches levels in Codex.
- `62f1df0`: `--only claude` updates an out-of-date Claude plugin without `--force`.
- `45c5fa7`: `status` reports missing hooks, and installs keep the permissions of your files.
- Tag `v0.23.0`: the release of the five commits above.
- `753a086` and `2b13ac8`: the new website.
- Tag `v0.23.1`: the release of the website.
- `e28c3e6`: four levels only, and the rewritten docs, website text and issue templates.
- `docs/README.md` is the documentation index, and `handoffs/` holds dated session handoffs.
- Tag `v0.24.0`: the release of `e28c3e6`. Every piped script and `PINNED_REF` use it.
- `6fd8dfe`: the Pi extension sets `event.systemPromptOptions.sections.tldr` rather than replacing the system prompt. `tests/installer/pi-extension.test.mjs` covers both paths.
- `b4fdc71`: the `ultra` length cap, the shorter skill description, and `npm test` without `HERMES_HOME`.
- Since `fd09e1f`: `src/hooks/tldr-config.js:42` handles bare activation, line 53 direct requests, line 84 command precedence and line 186 default resolution. Updated the shared instructions in `src/hooks/tldr-ruleset.js:56` and line 78, regenerated the rules and refreshed the hook checksums.
- `687ba19`: the README says TLDR is on from the first message in 41 agents (it said 20), and `evals/eval.py report` with no names reads every run under `evals/runs/`. Checked with `tests/test_eval.py`, `verify_repo.py`, `check-doc-sync.py` and `check-md-links.py`; `report` gives 1,544 calls on all runs, and prints "No runs yet" with exit 1 when `evals/runs/` is missing or empty.
- 2026-12-28, the six items of `docs/plans/2026-12-28-10x-followups.md`: `57301ff` (eval report rows per distinct rules text), `033c872` (`tldr config default` and default level in `status`), `883815f` (ACTIVATION column in `--list`), `48bb3e1` (`tldr doctor`), `92deb67` (`ultra` measurement in README, `docs/HONEST-NUMBERS.md`, `docs/index.html` and `evals/README.md`), `af847c6` (the `cand-d` comparison), and the `cand-d` wording shipped into `src/hooks/tldr-ruleset.js` with regenerated rules, checksums and docs.

- `ad05217`: the six items of `docs/plans/2026-12-29-10x-audit-round-2.md`.
- `187d4a6`: handoff SHA refresh.
- `c590059`: `TLDR_DEBUG_FILE=<path>` capture sink in `src/hooks/tldr-hook-input.js`, its test and docs; hook checksums regenerated.
- Tag `v0.25.0` (`e4da7c7`, 2026-12-29): the release of the `Unreleased` changes above; version bumped in `package.json`, `src/plugins/tldr-pi/package.json`, `.github/CITATION.cff`, `bin/install.js`, `docs/INSTALL.md`, `bin/lib/manifest.js` (`PINNED_REF`), the three install shims and the six hook scripts. Release: https://github.com/0p9b/TLDR/releases/tag/v0.25.0.

## Current state

| Claim | Label |
|---|---|
| Chat-only activation, direct requests, command precedence and fallback to the next valid setting | released in `v0.25.0` |
| The installer, hooks, plugins and evals described in `CLAUDE.md` | shipped on `main` |
| `npx --allow-git=root -y github:0p9b/TLDR` runs `main`, not local changes | externally verified for earlier revisions |
| The piped `src/hooks` scripts install the pinned version | externally verified |
| Claude Code, Codex, opencode, Hermes, Pi-Bolt, Vibe, Lite Agent and A0 Lite have TLDR on both Macs, installed from `v0.24.0` | externally verified |
| `docs/` is published on GitHub Pages | externally verified |
| Both Macs run `26715c1` for every harness they have: 15 on `air` (Claude Code, Hermes, Codex, Pi, Feynman, Pi Roam, Grok, dsh, Vibe, Lite Agent, A0 Lite, Antigravity, Qoder, Devin, Goose) and 12 on `studio` (the same minus Qoder, Devin, Goose); rules and hook outputs checked on both | externally verified |
| `ultra` default, `ultra` length cap and Pi home-rule support | released in `v0.25.0` |
| The nine agents that `status` lists, Antigravity included, have the `b4fdc71` rules on both Macs | externally verified for `b4fdc71`; on `studio`, eight are up to date with `48925f8` and Claude Code is disabled at `b4fdc71` (stale) |
| Pi-Bolt uses `~/AGENTS.md` and does not have a Pi-local `AGENTS.md` on either Mac | externally verified |
| `install.sh`, `install-full.sh` and `install.ps1` without a clone install `v0.25.0` | verified for the two `.sh` scripts and `install.ps1` in prior releases; `v0.25.0` bump checked by `verify_repo.py` |
| `tldr config default`, the default level line in `status`, the ACTIVATION column, `tldr doctor` and the `ultra` numbers | released in `v0.25.0` |
| `tldr doctor` on the maintainer's Mac: 11 passed, 0 failed, 2 not executed (Claude plugin and Pi extension) | externally verified 2026-12-28, read-only |
| Round-2 changes: `config default` rewrites rules files, `doctor` probes Pi/opencode/Claude plugin, statusline hashed ids, `TLDR_DEBUG` key log, agentic eval harness | released in `v0.25.0`; hook and plugin probes verified on both Macs, sandbox tests cover the rest |
| Both Macs at `main`: every agent `status` lists is up to date (13 on studio, 16 on air); `doctor` 11 passed / 0 failed on studio and 14 passed / 0 failed on air (2 not executed each). The TLDR block was appended to the restored `agents-md` contract files, so both contracts coexist. Pi-Bolt modules copied on both Macs. | externally verified 2026-12-28 |
| Both Macs at `5ffe5e4`: 13 agents each (studio and air), all up to date; `tldr doctor` 13 passed / 0 failed on both. Codex hooks active on both Macs without `--dangerously-bypass-hook-trust`. Active installed hook files and Pi-Bolt modules match `src/hooks/`. | externally verified 2026-12-29 |
| Devin, Goose and Qoder removed from `air` on 2026-12-29 at the user's request: TLDR uninstalled, their config dirs deleted, backup at `~/backups/tldr-nuked-agents-20261229`. `air` now has the same 13 agents as `studio`. | externally verified 2026-12-29 |
| `v0.25.0` released on `main` (`e4da7c7`, tag `v0.25.0`, GitHub release created). Both Macs pulled to `e4da7c7` and reinstalled: `status` shows this copy and last install `0.25.0`, 13 agents up to date each, `doctor` 13 passed / 0 failed on both, Codex hooks ran live on both, and the raw `install.sh` and `codeload` tarball at `v0.25.0` resolve. | externally verified 2026-12-29 |
| Skill-only `status` and `doctor` `SKILL.md` check (`bin/lib/install-skills.js`, `bin/lib/doctor.js`), with shared `~/.agents/skills` isolation and project-only `replit` support | shipped on `main` (`140b8b2`) |
| Both Macs (`studio`, `air`) at `70f17ae`, default `ultra`, 10 agents up to date (`claude` plugin `70f17ae8b84f`, `hermes`, `codex`, `pi`, `pi-roam`, `mistral`, `lite-agent`, `a0lite`, `copilot`, `antigravity`), `doctor` `10 passed / 0 failed / 0 not executed` on both, 13/13 installed rules/hook/Pi-Bolt files hash-identical across Macs, live prose and safety probes verified on both Macs | externally verified 2026-12-30 |
| Both Macs (`studio`, `air`) at `140b8b2`, default `ultra`, 10 agents up to date and `doctor` `10 passed / 0 failed / 0 not executed` on both (Claude Code, Hermes, Codex, Pi-Bolt, Pi Roam, Vibe, Lite Agent, A0 Lite, Copilot, Antigravity). Feynman TLDR removed on both Macs; `dsh` and `Grok Build` retired and deleted (including Dock entries and `machines-and-harnesses` skill) on both Macs. | externally verified 2026-12-30 |

## Verified and not verified

Verified for the activation and configuration changes (`48925f8`):

- `npm test` ran offline with a temporary home on Node 26.13.0. 535 tests passed. Seven PowerShell tests skipped locally because `pwsh` was unavailable. Checksums of 15 agent files on `studio` (and 28 in the prior run) stayed unchanged.
- GitHub CI run `51985523472` on `48925f8` passed (`363/363` JS and PowerShell tests across Node 20, 22 and 24, `0` skipped, and `gates`). `pages-build-deployment` for `48925f8` also passed.
- Generated rules, shell syntax (`bash -n`), hook checksums, `docs/index.html` asset refs (23), `npm pack --dry-run` hygiene (73 files), secret smoke scan, CLI dry-run, and Markdown links passed.
- A 2 MB fenced example left the level unchanged. A leading `/tldr lite` still took effect over a 2 MB tail. Null/empty/wrong-type/punctuation boundary inputs, symlink and malformed config fallback, a 70-deep directory past the 64-parent limit, malformed hook JSON stdin, repeated on/off requests, and 24 concurrent chats kept the expected levels.
- `opencode` and Pi-Bolt on `studio` hold the `48925f8` copies of `tldr-config.js` and `tldr-ruleset.js`.

Verified for earlier revisions:

- `npm test` on macOS with Node 22, 24 and 26, and in GitHub CI with the PowerShell tests.
- From GitHub, in a temporary `HOME`, with npm 10, 11 and 12: the piped `install.sh`, `tldr-install.sh` and `uninstall.sh`, and `npx` install, `status` and uninstall for Codex.
- The same with npm 12 for ten agents together, and an upgrade from `v0.21.0` with `update`.
- With npm 10, 11 and 12, for Codex and Cursor: an upgrade from `v0.21.0` to `v0.22.0` with the piped `install-full.sh`, a repeat run, `status` and uninstall.
- For `v0.24.0`: CI passed, the live website matches `docs/index.html`, and `status` on both Macs reports all eight agents up to date.
- From GitHub, in a temporary `HOME`, for Codex: an upgrade from `v0.23.1` with `npx ... update`, a repeat update, `status`, and uninstall with the piped `install-full.sh`. The piped `install.sh` of `v0.24.0` also works.
- On both Macs, before `e28c3e6`, each of the eight agents answered a live question that only the TLDR rules can answer. opencode on `air` did so with `-m ollama-cloud/glm-5.3-flash`, because its default local model server was not running.
- On both Macs, `/tldr ultra` in Claude Code and Pi-Bolt, and `stop tldr` in Claude Code, changed the level of that chat. So did a level switch in opencode.
- On both Macs, the two TLDR hooks in Codex are approved. In a real chat, `$tldr ultra` (`tldr ultra` on `studio`) and `stop tldr` changed the level.
- On both Macs, in a temporary `HOME`: a broken `hooks.json` is kept, a repeated install changes nothing, eight chats switched at once all get the new level, bad input and a 2 MB prompt do not fail, and uninstall leaves no TLDR file, only the `.bak` copies of files you already had and a few empty folders.
- This change: `npm test` ran on Studio and Air. The installed defaults, hook startup and command dispatch were checked on both Macs without sending a model request.
- On 2026-12-20, for the Pi extension fix, on both Macs in Pi-Bolt 1.5.0: the provider request holds the rules once and keeps the `skill-index` section of another extension. On `studio`: `/tldr off` removes the rules from the next request, and a resumed chat keeps that level.
- On 2026-12-23, for `b4fdc71`: `npm test` passed on both Macs with `HERMES_HOME` set to a decoy, and changed neither the decoy nor `~/.hermes`. GitHub CI passed.
- On 2026-12-23, one React question in Claude Code took 114 to 129 words with the old `ultra` rules and 38 to 42 with the new ones. This is a spot check, not an eval.
- On both Macs, Claude Code and Pi-Bolt kept the data-loss warning for a destructive git command, and Claude Code still gave a long answer when asked for detail.
- On 2026-12-23, Antigravity on `air` gave a short answer to the React question and kept the data-loss warning for the git command.
- On 2026-12-28, a live check on both Macs found every installed agent up to date at `3c8eab3`: each rules file carries the TLDR block and each installed hook command, run with `{}` input, prints it. `npm test` passed and left the live agent files unchanged.
- On 2026-12-28, after shipping the shorter rules: `npm test`, `verify_repo.py`, `check-doc-sync.py`, `check-md-links.py` and `git diff --check` passed. The installed agents on the Macs were not refreshed to the new rules yet.

Verified for the 2026-12-29 round-2 changes:

- `npm test` (offline, `env -u HERMES_HOME`, Node 26): all suites pass; 7 PowerShell tests skip locally without `pwsh`. New suites: `tests/installer/statusline.test.mjs` (4), `tests/installer/hook-input.test.mjs` (4), `tests/installer/doctor.test.mjs` (13, including Pi, opencode v1/v2 and Claude plugin probes), `tests/test_eval.py` (25, including agentic mode with a stub runner). `verify_repo.py`, `check-doc-sync.py`, `check-md-links.py` and `git diff --check` pass.
- Sandbox run of `config default off` and `full` against Codex, Pi and opencode installs: rules block stripped or rewritten, `doctor` exits 0 at the matching level and 1 when stale; `--dry-run` changes nothing.
- `python3 evals/eval.py run --mode agentic --max-usd 2 --dry-run` prints `48 agentic calls to make, 0 already done. Estimate $2.40, limit $2.00.` and makes no call.
- Release `v0.25.0`: `env -u HERMES_HOME -u OPENCLAW_WORKSPACE npm test`, `verify_repo.py`, `check-doc-sync.py` and `check-md-links.py` passed; `git push --atomic origin main v0.25.0` pushed commit `e4da7c7` and annotated tag `v0.25.0`; `gh release create v0.25.0 --verify-tag` created the release; both Macs updated and verified as in Current state.

Verified for the 2026-12-30 skill-only `status`/`doctor` check:

- Locked acceptance suite `tests/acceptance/skill-only-doctor.test.mjs` (6/6) and `tests/installer/doctor.test.mjs` (16/16) pass.
- Full `env -u HERMES_HOME -u OPENCLAW_WORKSPACE npm test`, `node scripts/build-rules.js --check`, `verify_repo.py`, `check-doc-sync.py`, `check-md-links.py`, and `git diff --check` pass, with live home files unchanged.
- Stress checks pass: valid vs broken symlink to `SKILL.md`, directory at `SKILL.md`, and standalone `bin/lib/doctor.js` load without `src/`.
- Live `node bin/install.js status --no-color` and `node bin/install.js doctor --no-color` on `studio`: 13 agents up to date, 13 passed / 0 failed / 0 not executed.

Verified for the 2026-12-30 prose-reduction rollout (`70f17ae`):

- Full repo gate (`env -u HERMES_HOME -u OPENCLAW_WORKSPACE npm test`, `node scripts/build-rules.js --check`, `python3 -B tests/verify_repo.py`, `python3 -B tests/check-doc-sync.py`, `python3 -B tests/check-md-links.py`, `git diff --check`) plus 3 stress checks on Antigravity malformed/2 MB inputs, `session.system()` recency branches, and `reminder()` constraints passed.
- Both Macs (`studio`, `air`) synced and refreshed: `status` 10/10 up to date (`claude` plugin `70f17ae8b84f`, `hermes`, `codex`, `pi`, `pi-roam`, `mistral`, `lite-agent`, `a0lite`, `copilot`, `antigravity`), `doctor` `10 passed / 0 failed / 0 not executed` on both, 13/13 installed rules, hook, and Pi-Bolt module files hash-identical (`MISMATCHES: 0`).
- Live prose probes (`"What is a closure in JavaScript?"`): `studio` — `claude` 13w (and 5w; safety 18w), `codex` 12w, `pi-bolt` 16w (and 6w), `hermes` 9w, `vibe` 6w, `lite` 6w, `a0lite` 5w, `copilot` 13w; `air` — `claude` 14w (and 7w; safety 22w), `codex` 15w, `pi-bolt` 16w (and 10w), `hermes` 8w, `vibe` 21w (via `air` Terminal), `lite` 6w, `a0lite` 6w, `copilot` 15w, `agy` 6w (via `air` Terminal).
- Blocked live probe (user gate): `studio` `agy` 1.6.6 returns `authentication required` even in `studio` Terminal (`agy login` required). `pi-roam` is GUI-only (files hash-identical, `status`/`doctor` pass on both Macs).
- Website (`docs/index.html`) updated to 2026-12-30 measured `ultra` numbers; dated handoff written to `handoffs/tldr-prose-10x-rollout_handoff_12-30-2026_16-53.md`.

Verified for the 2026-12-30 two-Mac fleet setup and retirements:

- Both Macs (`studio`, `air`) synced at `140b8b2`, clean tree, `doctor` `10 passed / 0 failed / 0 not executed` on both, all 10 agents' instruction files and Pi-Bolt modules hash-identical across Macs.
- Live prose probes (`"What is a closure in JavaScript?"`) passed on both Macs for all 9 CLI harnesses: `claude` (15w/11w), `codex` (11w/11w), `pi-bolt` (16w/7w), `hermes` (16w/9w), `vibe` (20w/17w), `lite` (8w/6w), `a0lite` (7w/6w), `copilot` (16w/14w), `agy` via Terminal (5w/6w). Safety warning retention verified live on `claude` and `codex`.
- Pi Roam `~/.config/pi/AGENTS.md` and `~/.config/pi/skills/tldr/SKILL.md` verified hash-identical and passing `status`/`doctor` on both Macs.
- Feynman TLDR removed on both Macs (`~/.feynman/agent/AGENTS.md` stripped, `skills/tldr` absent); `dsh` and `Grok Build` retired and deleted (app, dirs, caches/plists, Dock entries, `machines-and-harnesses/SKILL.md`, `.overrides.json`, `agents-md-sync`) with zero leftovers on both Macs.

Verified for the 2026-12-29 live capture (item 5, `c590059`):

- Live hook payload key names, captured with `TLDR_DEBUG_FILE` (or `--debug` for Claude Code):

| Agent | Macs | Event | Keys | Id key accepted by `sessionIdOf` |
|---|---|---|---|---|
| Claude Code | studio, air | SessionStart | `session_id, transcript_path, cwd, hook_event_name, source` | `session_id` |
| Claude Code | studio, air | UserPromptSubmit | `session_id, transcript_path, cwd, prompt_id, permission_mode, hook_event_name, prompt` | `session_id` |
| Codex | studio, air | SessionStart | `session_id, transcript_path, cwd, hook_event_name, model, permission_mode, source` | `session_id` |
| Codex | studio, air | UserPromptSubmit | `session_id, turn_id, transcript_path, cwd, hook_event_name, model, permission_mode, prompt` | `session_id` |
| Copilot | studio, air | sessionStart | `sessionId, timestamp, cwd, source, initialPrompt` | `sessionId` |
| Antigravity | studio | PreInvocation | `artifactDirectoryPath, conversationId, cwd, hookEventName, initialNumSteps, invocationNum, lastUserInput, modelName, rootConversationId, transcriptPath, workspacePaths` | `conversationId` |

- Every captured agent sends a key that `sessionIdOf` accepts; no code change was needed.
- Not captured: Grok has no runnable CLI on either Mac; Devin and Qoder were removed from `air` on 2026-12-29; Antigravity on `air` fails over SSH because the login keychain is locked (`agy` works in the GUI session). Copilot has only the `sessionStart` TLDR hook.
- Codex skipped the TLDR hooks after the reinstall until re-approved; `studio` was re-approved in `/hooks` (`t`), `air` already showed 4/4 SessionStart and 3/3 UserPromptSubmit active. Both Macs then ran both TLDR hooks live without `--dangerously-bypass-hook-trust`.

Not verified:

- Live hook payload capture for Grok (no CLI on either Mac) and Antigravity on `air` (`agy` fails over SSH while the login keychain is locked; logged in in the GUI session).
- The agentic eval harness has not called a model. No cost, pass rate or token figures exist for tool-use sessions.
- The round-2 changes were tested in sandboxes, not on live agent installs. `doctor` on the maintainer's Macs was not re-run after the probes were added.
- The activation and configuration changes were tested in sandboxes, not in live agents or paid evals.
- A steady reply length in Vibe. Most replies had 7 to 35 words, but two had 87 and 132.
- The Pi extension fix on plain Pi, and on a Pi without `systemPromptOptions`. Only the test covers the fallback.

- The Opus 5.5 eval run is partial, and levels other than `full` and `ultra` were only sampled. The `ultra` run spent $3.91 of the approved $10 on Haiku 5.5 and Sonnet 5.5 (3 repeats, 384 calls); Opus 5.5 and Haiku 4.5 were not run at `ultra`. Limits: `docs/HONEST-NUMBERS.md`.
- The `tldr doctor` hook run was tested in sandboxes for Codex and Cursor and once on the maintainer's Mac; other agents' hooks rely on the same code path.
- Item 6 (input cost): candidate `cand-d` was run on 2026-12-28 with the user's approval, $5.79 for 576 calls (total eval spend $9.70 of $10). Same-run results: Haiku 5.5 cand-d 130 output tokens, 92% correct, 11/12 safety against the previous `ultra` wording 136, 93%, 11/12; Sonnet 5.5 cand-d 97, 100%, 12/12 against 102, 95%, 8/12; added input +433 against +491. Shipped with the user's approval; `render({form:'rules',level:'ultra'})` matches `evals/runs/arms/cand-d.txt` byte for byte. The condensed shared paragraphs also shorten `lite` and `full`. Per-request sizes before the change: session start rules 1,272 / 1,313 / 1,479 bytes (`lite` / `full` / `ultra`), follow-up reminders 139 / 155 / 222 bytes.
- The piped `.ps1` scripts from GitHub on Windows. Neither Mac has `pwsh` for the PowerShell runtime tests.
- A live model evaluation of the new default in real agents. The 2026-12-28 eval covers Haiku 5.5 and Sonnet 5.5 in Claude Code only.
- Real agents other than those eight and Antigravity. Their files and hooks are tested, not their behaviour.

## Open user gates

- Antigravity on `air`: `agy` is logged in in the GUI session but SSH runs fail with "authentication required" because the login keychain is locked. Run one prompt in air's Terminal (not SSH) to capture its live payload keys.
- Item 6 spend: run `python3 evals/eval.py run --mode agentic --max-usd <N>` only after approving the spend; show the `--dry-run` estimate first, then add results to `evals/README.md`.
- Future releases need separate approval. `v0.25.0` is released and `PINNED_REF` names it.
- Public history at `583a53d` still holds `graphify-out/` and a local home path. Decision: leave it; no history rewrite.

## Next steps

After a rules change, the installed copies on the maintainer's Macs are stale until `node bin/install.js --only <id> --non-interactive` is run, and Pi-Bolt needs `tldr-config.js` and `tldr-ruleset.js` copied to `~/dev/pi-extensions/modules/tldr/lib/`.

For a local recheck, run `node scripts/build-rules.js --check`, `npm test` and `git diff --check`. Keep temporary test folders outside the documentation scan. `tests/check-md-links.py` scans every Markdown file under the checkout except those in `.git`.

To refresh the agents on a Mac after a change: `git pull --ff-only`, then `node bin/install.js --only <id> --non-interactive` for each agent that `node bin/install.js status` reports as out of date.

To release `vX.Y.Z`, after approval:

1. Set the version in `package.json`, `src/plugins/tldr-pi/package.json`, `.github/CITATION.cff` (also its date), `bin/install.js` and `docs/INSTALL.md`.
2. Move `Unreleased` in `CHANGELOG.md` under the new version.
3. Set the default ref to `vX.Y.Z` in `install.sh`, `install-full.sh`, `install.ps1`, `bin/lib/manifest.js` (`PINNED_REF`) and the six `src/hooks/{install,tldr-install,uninstall}.{sh,ps1}`.
4. `npm test`, then commit, tag, and push `main` and the tag together: `git push --atomic origin main vX.Y.Z`. The scripts on `main` need the tag.
5. `gh release create vX.Y.Z --verify-tag`, with the changelog section as notes.

## Gotchas

- The piped installer reads the pinned release (`v0.25.0`), not this checkout.
- On `studio`, the active Claude Code plugin cache is `c59005961dda`; older cache folders remain but are not active.
- A Hermes shell exports `HERMES_HOME`. Before `b4fdc71`, `npm test` in such a shell removed TLDR from the real Hermes home. `tests/run-all.mjs` now drops the variable. A test file run on its own does not have that guard: use `env -u HERMES_HOME`.
- Pi-Bolt on the maintainer's Macs loads its own copy of the rules. After a rules change, copy `tldr-config.js` and `tldr-ruleset.js` from `src/hooks/` to `~/dev/pi-extensions/modules/tldr/lib/`.
- The pinned `v0.25.0` scripts include the Pi home-rule support; older pinned releases (`v0.24.0` and earlier) can recreate the Pi-local file.
- In Pi, returning `{ systemPrompt }` from `before_agent_start` replaces the whole prompt and discards the sections of other extensions. Change `event.systemPromptOptions.sections` instead.
- A push to `main` reaches `npx --allow-git=root -y github:0p9b/TLDR` users at once, and publishes `docs/` to GitHub Pages.
- `PINNED_REF` and the six hook scripts must name the same version, and it must have every file in `HOOK_FILES`. `v0.21.0` does not.
- `bin/lib` must load without `src/`.
- Changing the rules means editing `src/hooks/tldr-ruleset.js`, running `node scripts/build-rules.js`, and regenerating `src/hooks/checksums.sha256`.
- npm 12 refuses packages from GitHub without `--allow-git=root`, and npm 10 cannot run a full commit hash from git. So the docs use the flag, and the piped scripts use a tarball URL.
- The PowerShell tests need `pwsh` and skip without it. GitHub's runners have it.
- On the maintainer's Macs, `~/.codex/AGENTS.md`, `~/.vibe/AGENTS.md` and `~/.config/opencode/AGENTS.md` are copies of `~/.agents/AGENTS.md` plus the TLDR block. `~/.agents/skills/.bin/agents-md-sync --apply` refreshes the copies and keeps the block.
- 2026-12-28 23:18–23:19, a `~/dev/agents-md` session (`5274a0d`) replaced the global instruction files on both Macs with the Minimal response contract (sha256 `445fefcc1f2b`), dropping the TLDR fenced block. Backups: `~/backups/agents-md-match-20261228-231833/` (studio) and `~/backups/agents-md-match-20261228-231920/` (air). Affected: studio Hermes, Codex, Grok, Vibe, Copilot, Antigravity; air Hermes, Codex, Grok, Copilot, Antigravity. Resolved the same day: `node bin/install.js --only ... --non-interactive` re-appends the fenced TLDR block and keeps the contract text; files now sha256 `07cc8234ef1f` (Hermes `d42330db85f4`). If `agents-md-sync --apply` drops the block again, rerun the installer for those agents.
- Codex rejects `/tldr` as an unknown command. Type `$tldr <level>` there.
- Codex skips a hook whose definition changed until it is approved again in `/hooks` (`t` trusts all). After the `c590059` reinstall, `studio` needed re-approval; `air` was already active. On the maintainer's Macs, Syncthing shares `~/.codex/config.toml` and `~/.codex/hooks.json`, so change them on one Mac only, and one approval covers both.
- opencode v2 finds the plugin folder by itself. A `plugin` entry in a config that has a `plugins` array is wrong, and the installer removes it.

## How to run and test

```bash
npm test
python3 tests/verify_repo.py
```
