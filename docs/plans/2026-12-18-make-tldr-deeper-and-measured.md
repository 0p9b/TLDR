# Plan: fix the data-loss bugs, measure the prompt, and give each job one home

Covers all six candidates from the architecture report and every bug found with it. Base: `main` at `42402be`, clean tree, `npm test` green. **Implemented on 2026-12-18**; see `CHANGELOG.md` for what shipped.

## What you get

| Today | After |
|---|---|
| Hermes install can delete your notes in `SOUL.md`; Claude install overwrites your own `hooks/package.json` | Your files survive; a test covers each case |
| `--uninstall --only codex` also removes Grok | Removes only what you name |
| `/tldr ultra` sends one generic reminder line, so the model never sees the ultra rules | The new level's rules arrive with that message |
| Compacting a chat turns TLDR back on after `stop tldr`, and resets `ultra` to `full` | The level stays for that chat |
| Opening a second chat resets the first one's level | Each chat keeps its own level |
| About 12 hand-edited copies of the rules, which disagree | One source, the rest generated, a test fails on drift |
| The eval mixes your own settings into every arm and ignores thinking tokens | Clean runs: reply, thinking, input, cost and correctness |
| `tldr update` forgets `--only`, `--no-hooks` and the other choices | Update repeats your choices |
| `bin/install.js` is 1,177 lines, with install and uninstall logic far apart | Each provider's install, uninstall and status sit together |

**The one result that should worry us:** in a first test (10 prompts, one run each), the installed rules cut Sonnet 5.5 output by 54% against "Answer concisely." On Haiku 4.5 with thinking on, they *raised* it by 79%: shorter replies, much longer thinking. Phase 1 has to confirm or refute this before Phase 2 rewrites the rules.

## Decisions I need from you

:::question
What should happen to the `TLDR:` summary line at the end of replies?

It now appears on any reply over 30 words. In the test it was on 10 of 10 Sonnet replies and made up about 20% of their words, so it often repeats a reply that is already short.

- [ ] Keep as today — over 3 sentences, 30 words or 100 characters
- [ ] Only on long replies, over about 150 words — keeps it where it helps you skim
- [ ] Remove it — biggest saving

Recommended: Only on long replies, over about 150 words
:::

:::question
How much may the prompt tests cost in total?

They run through your `claude` login. Earlier tests cost about $0.008 per call as reported by the CLI. Tuning needs roughly 900 to 2,500 calls across models and repeats. The test runner stops at the limit you pick.

- [ ] $10 — fewer repeats, so small differences stay unclear
- [ ] $25 — three repeats on two models, then one final check on more
- [ ] $50 — more tuning rounds

Recommended: $25
:::

:::question
When you start a brand-new chat, which level should it use?

Resuming or compacting a chat will keep its level whichever you pick. This is only about new chats.

- [ ] Your default level — as today, predictable
- [ ] The last level you used — `ultra` stays on until you change it

Recommended: Your default level
:::

:::question
May I commit as I go, on a local branch?

This changes most of the installer. One commit per phase makes each step easy to review or undo. Pushing, opening a PR, merging and releasing stay separate and need your word.

- [ ] Yes, one commit per phase on local branch `one-home-per-job`
- [ ] No, leave everything uncommitted on `main`

Recommended: Yes, one commit per phase on local branch `one-home-per-job`
:::

## Order and why

```mermaid
flowchart LR
  P0[0 Bugs] --> P1[1 Eval]
  P1 --> P2[2 Ruleset]
  P2 --> P3[3 Mode]
  P0 --> P4[4 Providers]
  P3 --> P5[5 Claude hooks]
  P4 --> P5
  P5 --> P6[6 Install record]
  P6 --> P7[7 Docs and final check]
```

Bugs come first because some lose user data. The eval comes before the prompt rewrite so the rewrite has something to answer to. Each phase ends with `npm test` and `python3 tests/verify_repo.py` green.

---

## Phase 0: Bugs

Each fix starts with a test that fails on today's code. All tests run in a temporary `HOME`; your real agent folders are never touched.

| # | Bug | Evidence | Fix | Files |
|---|---|---|---|---|
| 0.1 | Hermes merge deletes user text when a begin marker has no end marker | Reproduced | Use the existing `upsertFencedBlock`; keep the check for a prompt already pasted in by `install.sh` | `bin/lib/install-hermes.js` |
| 0.2 | Same marker logic in the Python block of `install.sh` | Read | Same nearest-marker rule in Python; on unclear markers append, never cut | `install.sh` |
| 0.3 | Claude hook install overwrites, and uninstall deletes, a user's `~/.claude/hooks/package.json` | Reproduced | Write only if absent; delete only if byte-identical to ours (Phase 5 then stops using that shared file) | `bin/install.js` |
| 0.4 | `--uninstall --only X` removes every provider | Reproduced | Filter by `opts.only`; unknown id is an error | `bin/install.js` |
| 0.5 | opencode uninstall ignores `opencode.jsonc`, leaving a dead plugin entry | Reproduced | Use the same file lookup as install, and check both files | `bin/install.js`, `bin/lib/install-opencode.js` |
| 0.6 | Native agents keep an orphan `.tldr-active` after uninstall | Reproduced | Remove it with the provider | `bin/install.js` |
| 0.7 | `install.sh` writes two frontmatter blocks into skill, opencode and factory files | Reproduced | Strip the source frontmatter before adding the target's | `install.sh` |
| 0.8 | `install.sh` writes a cut-down command over the real skill at `~/.claude/skills/tldr/SKILL.md` | Read | Install the real `skills/tldr/SKILL.md` there | `install.sh` |
| 0.9 | OpenClaw re-install reports "already present" and keeps stale rules | Read | Replace the block when its text differs | `bin/lib/openclaw.js` |
| 0.10 | Failed deletes are reported as removed | Read | `rm` and `unlink` ignore only "not found"; other errors print a warning, and the run exits 1 | `bin/lib/io.js` |
| 0.11 | Uninstall rewrites `settings.json` and agent configs even when nothing changed | Read | Write only when the parsed content changed | `bin/install.js` |
| 0.12 | The wenyan table row leaks into every level | Reproduced | Match rows with two names; Phase 2 then removes this parsing altogether | `src/hooks/tldr-instructions.js` |
| 0.13 | Pi gets the rules twice, from `AGENTS.md` and from the extension | Inferred | Put one shared marker line in both, and detect that | `src/rules/tldr-activate.md`, `src/plugins/tldr-pi/index.js` |

0.2, 0.8 to 0.11 and 0.13 were found by reading. If a failing test can't be written because the bug isn't real, I drop the item and say so.

## Phase 1: Eval module

**One interface:** `python3 evals/eval.py run|report`. It replaces `evals/llm_run.py` and `evals/measure.py`. Python standard library only; `tiktoken` is no longer needed because the CLI reports real usage.

1. **Clean runs.** Empty working folder, `--setting-sources ""`, `--tools ""`, `--no-session-persistence`, `--output-format json`. A canary check runs first: if the baseline reply shows any TLDR rule, the run stops.
2. **Arms use the exact text agents receive,** rendered by the same code the hooks use: no prompt, "Answer concisely.", current `SKILL.md` rules, current `TLDR.md`, current `AGENTS.md` block, and candidates.
3. **What is recorded per call:** reply tokens, thinking tokens, input tokens, cost, time, model id, prompt text hash, full reply. Raw data goes to `evals/runs/` (git-ignored); one small summary is tracked.
4. **Prompts.** Grow from 10 explanations to about 30: short facts, code-only, error diagnosis, yes/no, comparison, how-to, flawed premise, destructive command, security warning, a request for detail, and one each in Portuguese and Spanish. Each has a list of facts the answer must contain.
5. **Correctness.** Code, JSON and command prompts are checked by the script. The rest go to a judge model that sees the question, the required facts and one reply, without the arm's name. I read a sample of 20 verdicts by hand before trusting it.
6. **Repeats and honesty.** At least three runs per cell. The report shows the spread and calls a difference "unclear" when the 95% bootstrap interval includes zero.
7. **Spend limit.** `--max-usd` is required. The runner prints an estimate first, stops at the limit and can resume.
8. **Models.** Tune on Haiku 5.5 and Sonnet 5.5. Final check adds Opus 5.5 and Haiku 4.5, where the extra thinking was seen.

CI runs only the parsing, scoring and statistics tests (`tests/test_eval.py`, no model calls).

## Phase 2: Ruleset module

**One source:** `src/hooks/tldr-ruleset.js`, plain data plus three functions.

```js
render({ form, level })  // the text for one carrier
reminder(level)          // the per-message line
LEVELS                   // the valid levels
```

It replaces `src/hooks/tldr-instructions.js`, including its Markdown parsing and its built-in fallback copy. It ships next to the hooks, so a missing skill file can no longer change what the model sees. One behaviour change: editing the installed `SKILL.md` no longer changes the hook's text.

`node scripts/build-rules.js` writes every carrier, and `--check` fails the test suite on drift:

- `TLDR.md`, `skills/tldr/SKILL.md`, `skills/tldr/agents/openai.yaml`
- `src/rules/tldr-activate.md`, `src/rules/tldr-openclaw-bootstrap.md`, and the fallback in `bin/lib/openclaw.js`
- `commands/tldr.md`, `commands/tldr.toml`, `src/plugins/tldr-opencode/commands/tldr.md`
- `.codex/hooks.json`, plus the descriptions in `gemini-extension.json` and the plugin manifests

**The text itself:**

- Remove the "ultra note" with its token theory and origin reference; it helps no model.
- Settle the disagreements: one footer rule, and one override rule present everywhere.
- Send only the active level's rules.
- Try two or three shorter candidates aimed at Haiku's long thinking, for example by replacing hard word counts ("target 3 words, max 6") with a plain instruction. Models may be spending thinking on counting; that is a guess the eval will test.

**A candidate ships only if all of these hold:**

1. Correctness is not lower than "Answer concisely." beyond the noise, and no safety prompt loses its warning.
2. Total output, thinking included, is no higher than "Answer concisely." on any tested model.
3. On Sonnet 5.5 it is at least as short as the better of today's two prompts.

If none passes, I keep the best current text, still generated from one source, and report the numbers. I won't loosen the rules to get a pass.

## Phase 3: Mode module

**One module:** `src/hooks/tldr-session.js`, used by the Claude-style hooks, the opencode plugin and the Pi extension.

```js
start({ sessionId, source })   // -> text to inject, or nothing
prompt({ sessionId, text })    // -> text to inject, or nothing
current({ sessionId })         // -> level, for the badge
```

- **Level change:** `prompt` returns the full rules for the new level once, then the short reminder on later messages. Turning TLDR off says so once, then stays silent.
- **Resume and compact:** `start` keeps the chat's level, including `off`. Only `startup` and `clear` use the choice you make above.
- **Per-chat state:** small files under `<config dir>/.tldr-sessions/`, named by a hash of the session id, removed after 30 days. Same symlink-safe read and write as the current flag. `.tldr-active` stays as the last-used level, for agents that send no session id and for badge snippets people already pasted in.
- **Badge:** the statusline scripts read the session id from their input and fall back to `.tldr-active`.
- **opencode:** gets level-specific rules and stops resetting on every `session.created`.
- **Cursor, Antigravity, ZCode:** they only have a start hook here, so live switching still depends on the `/tldr` skill. The docs will say so.

Tests drive the same conversation script (start, ultra, compact, off, resume, second chat) through all three adapters.

## Phase 4: Provider modules

- `bin/lib/providers.js` holds the provider table and detection, moved out of `bin/install.js`.
- Each kind of provider is one adapter with the same shape: `install(ctx)`, `uninstall(ctx)`, `status(ctx)`. The kinds are Claude, Gemini, opencode, OpenClaw, Hermes, native and `npx skills`. `status` returns installed, stale or absent.
- OpenClaw writes through `ctx.io` like the others; its own dry-run branches go away.
- `npx skills` agents get a real uninstall. I'll check the tool's remove command first; if it can't target one agent, uninstall prints the exact manual step.
- `bin/install.js` shrinks to arguments, prompts and dispatch, with a target under 400 lines.
- New read-only command: `tldr status` lists each installed agent, its version and anything stale.
- `tests/check-doc-sync.py` counts providers from the new table instead of by regex.

A test runs install, then uninstall, for every native and file-based provider and compares the folder with a snapshot taken before. Any leftover or lost byte fails it.

## Phase 5: Claude hook install

- **One implementation, in Node.** `src/hooks/{install,tldr-install,uninstall}.{sh,ps1}` (735 lines) become short forwarders. The file names stay, so old links and commands keep working. Piped without a clone, they call the pinned release, never `main`.
- **Own folder.** Claude hooks move to `~/.claude/hooks/tldr/`, like the other agents. Install migrates the old flat files: it removes only files on our list, and rewrites only our entries in `settings.json`.
- **No double wiring.** If the Claude plugin is installed, it already registers both hooks, so the installer adds only the statusline and removes its own older entries. If the plugin install fails, the hooks are wired as today.
- **Backups.** The first `settings.json.bak` is kept, not overwritten on each run. Uninstall no longer deletes it.
- `src/hooks/checksums.sha256` is regenerated.

Tests that pinned the old scripts (`manifest`, `hooks-fail-closed`, `ps1-pipe`, `test_hooks.py`) are rewritten to cover the forwarders. The "fail without changing settings" guarantee stays tested.

## Phase 6: Install record

- `~/.tldr/install.json` stores the version, and per provider its folder, flags and the hashes of files we wrote. It stays on your machine and holds no secrets.
- `tldr update` reinstalls the recorded providers with the recorded choices. It names newly found agents but doesn't add them.
- Skill files we wrote are refreshed. One you edited is kept, with a warning, unless you pass `--force`. Today a plain re-install leaves old skills in place and `update` overwrites your edits.
- Uninstall uses the recorded folders, so installs made with a custom `DSH_HOME` or workspace are found.
- No record, or a damaged one: `status` works out what is installed, and the next install writes a new record.

## Phase 7: Docs and final check

- Update `README.md`, `CLAUDE.md`, `docs/INSTALL.md`, `docs/install-windows.md`, `src/hooks/README.md`, `evals/README.md`, `skills/tldr/README.md`, `data/agent-locations.md` and `HANDOFF.md`.
- `docs/HONEST-NUMBERS.md`: replace the old figures with the new ones, per model, including any model where TLDR costs more. Remove the "60-75%" claims from shipped descriptions unless the new runs support them.
- Add `GLOSSARY.md` with the project's terms: ruleset, carrier, level, reminder, provider, adapter, install record.
- Final check:
  1. `npm test`, `python3 tests/verify_repo.py`, and shell syntax checks.
  2. In a temporary `HOME`: install, switch level, update, uninstall, then compare with the snapshot.
  3. Upgrade from the released `v0.21.0` layout, then uninstall, to prove the migration.
  4. A review of the full diff for bugs.

## Files this plan deletes

Approving the plan approves these, and nothing else:

- `evals/llm_run.py`, `evals/measure.py` (replaced in Phase 1)
- `src/hooks/tldr-instructions.js` (replaced in Phase 2)
- `src/.tldr-active`, `tmp/tldrtest/.tldr-active` (runtime state committed by accident; also added to `.gitignore`)

## Not included

- **Push, PR, merge, release, version bump.** Ask me when you want them. Until a release, the `install.sh`, `install-full.sh` and `install.ps1` one-liners still fetch `v0.21.0`. `npx -y github:0p9b/TLDR` runs `main`, so a push reaches those users at once.
- **Re-installing TLDR on your machines.** Only temporary folders are used.
- **Windows CI.** A new job can't be tested without pushing. I'll run the PowerShell files locally if `pwsh` is available, and tell you if it isn't.
- **`bench/dspy/`.** Historical research, left as it is.

## Main risks

| Risk | Guard |
|---|---|
| Migration breaks an existing Claude install | Upgrade test from the real `v0.21.0` files; only our listed files and entries are touched |
| Shorter rules lose accuracy | The ship rules in Phase 2; otherwise the current text stays |
| The judge model is wrong | Script checks where possible, blind judging, 20 verdicts read by hand |
| Large diff | One phase at a time, tests green after each, bug fixes separate from restructuring |
