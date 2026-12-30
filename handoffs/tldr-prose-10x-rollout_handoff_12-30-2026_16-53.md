# Handoff: tldr-prose-10x-rollout

- Created: 12-30-2026 16-53 New York
- Machine: studio + air
- Project: /Users/user/dev/TLDR
- Branch: main @ 9ab5a15
- Continues from: tldr-v0-24-0-release_handoff_12-19-2026_17-18.md

## Current state
The 10x prose-reduction pass (`70f17ae`) is merged to `main`, pushed to `origin/main`, pulled on `air`, and rolled out to all 10 TLDR-installed agents on both `studio` and `air` (`status` 10/10 up to date, `doctor` 10/10 pass, 13/13 rules/hook/Pi-Bolt files hash-identical across Macs). Repo docs (`README.md`, `docs/HONEST-NUMBERS.md`, `evals/README.md`, `CHANGELOG.md`, `HANDOFF.md`) and the GitHub Pages site (`docs/index.html`) are updated with the 2026-12-30 measured eval numbers. Three live CLI probes remain gated by per-Mac sign-in / macOS Keychain lock (`agy` on `studio`, `vibe` and `agy` over SSH on `air`).

## Done
- Tightened `ultra` in `src/hooks/tldr-ruleset.js` (`70f17ae`) to a single-line 1–2 bare-fragment cap with 6-word single-fact target, banning second paragraphs, lists, unasked code blocks, parentheticals, examples, and tips; capped `SAFETY` to one short sentence; removed the 150-word `TLDR:` footer from all levels; added tool-narration suppression to `SHARED` and `reminder()`.
- Updated `src/hooks/tldr-activate.js` so Antigravity `PreInvocation` turn 2+ (`invocationNum > 1`) routes through `session.prompt` with `lastUserInput` (short reminder + live mode switching; empty `injectSteps: []` when off).
- Updated `src/hooks/tldr-session.js` so `session.system()` (opencode/Pi) appends `reminder(level)` even when `AGENTS.md` already carries `marker(level)`.
- Rebuilt all generated rules (`node scripts/build-rules.js`) and `src/hooks/checksums.sha256`; verified 3-round evals (`$9.26` total spend): Sonnet 5.5 `83` output tok (−79% vs `concise`, −39% non-detail reply tok vs prior `ultra`, `97%` correct, `12/12` safety), Haiku 5.5 `111` output tok (−73%, −50% non-detail reply tok, `11/12` safety, `81%` correct), 4-task agentic spike `16/16` checks passed (`15.5w` vs `22.4w` prior `ultra` and `39.9w` `concise`).
- Refreshed all 10 installed agents on both `studio` and `air` (`claude` plugin `70f17ae8b84f`, `hermes`, `codex`, `pi`, `pi-roam`, `mistral`, `lite-agent`, `a0lite`, `copilot`, `antigravity`), copied `tldr-{config,ruleset,session}.js` to `~/dev/pi-extensions/modules/tldr/lib/` and `commands/tldr.md` to `~/.claude/commands/tldr.md` on both Macs.
- Verified 13/13 installed rules, hook, and Pi-Bolt module files hash-identical across `studio` and `air`, plus live prose probes on `studio` (`claude` 13w, `codex` 12w, `pi-bolt` 16w, `hermes` 9w, `vibe` 6w, `lite` 6w, `a0lite` 5w, `copilot` 13w; `claude` safety 18w) and `air` (`claude` 14w, `codex` 15w, `pi-bolt` 16w, `hermes` 8w, `lite` 6w, `a0lite` 6w, `copilot` 15w; `claude` safety 22w).
- Updated `docs/index.html`, `README.md`, `docs/HONEST-NUMBERS.md`, `evals/README.md`, `CHANGELOG.md`, and `HANDOFF.md`.

## Decisions
| Decision | Alternatives | Why |
|---|---|---|
| Ship `cand-i` (single-line cap + 6-word single-fact target + "add only words needed for every required fact") | `cand-j` (no word target), `cand-e` (no single-line cap) | `cand-i` held `97%` correctness and `12/12` safety on Sonnet 5.5 while cutting non-detail reply tokens −39%; `cand-j` dropped Sonnet to `92%` and Haiku safety to `9/12`. |
| Remove 150-word `TLDR:` footer from all levels | Remove from `ultra` only; reword trigger | Eliminated Haiku pink-elephant `TLDR:` footers on 15-word replies and cut `detail-dns` thinking spikes across all levels. |
| Document Haiku 5.5 `81%` correctness tradeoff honestly and recommend `full` on small models | Weaken `ultra` back to 25+ words | Preserves the −41% to −54% prose reduction on frontier models while giving small-model users an explicit switch. |
| Keep `PINNED_REF` at `v0.25.0` (no release tag yet) | Cut `v0.26.0` immediately | Release tagging requires separate user approval. |

## Next steps
1. On `studio` (local Terminal): run `agy login`, then `agy -p "What is a closure in JavaScript?" --print-timeout 45s` to verify live Antigravity CLI prose.
2. On `air` (local GUI Terminal, where login keychain is unlocked): run `vibe -p "What is a closure in JavaScript?"` and `agy -p "What is a closure in JavaScript?" --print-timeout 45s` to verify live prose on `air`.
3. When ready to cut `v0.26.0`, follow the release checklist in `HANDOFF.md` (requires explicit approval).

## Blockers and open questions
- `studio` `agy`: signed out (`Error: authentication required. Run 'agy login'`). Unblocked by running `agy login` on `studio`.
- `air` `vibe` and `agy` over SSH: macOS Keychain is locked in SSH sessions. Unblocked by running those two probes in `air`'s local GUI Terminal.
- `pi-roam` (both Macs): GUI-only app with no CLI; `~/.config/pi/AGENTS.md` and `SKILL.md` are hash-identical and pass `tldr status`/`doctor`.

## Key files
| Path | Machine | Why it matters |
|---|---|---|
| `/Users/user/dev/TLDR/src/hooks/tldr-ruleset.js` | studio + air (git) | Single source of truth for all TLDR prompts, levels, and reminders |
| `/Users/user/dev/TLDR/src/hooks/tldr-activate.js` | studio + air (git) | SessionStart + Antigravity PreInvocation turn-2+ handler |
| `/Users/user/dev/TLDR/src/hooks/tldr-session.js` | studio + air (git) | Shared session tracker + opencode/Pi recency reminder injection |
| `/Users/user/dev/TLDR/docs/index.html` | studio + air (git -> GH Pages) | Published website with 2026-12-30 measured numbers |
| `/Users/user/dev/TLDR/docs/HONEST-NUMBERS.md` | studio + air (git) | Full measured tables, tradeoffs, and agentic spike numbers |
| `/Users/user/dev/TLDR/evals/README.md` | studio + air (git) | Eval methodology and 2026-12-30 single-turn + agentic results |
| `~/dev/pi-extensions/modules/tldr/lib/tldr-{config,ruleset,session}.js` | per Mac (copied) | Pi-Bolt's local copy of the shared TLDR modules |
| `~/.lite-agent/AGENTS.md`, `~/.codex/hooks.json`, `~/.codex/config.toml` | Syncthing-synced | Shared between `studio` and `air`; edit on one Mac only |

## Gotchas
- `a0lite` takes prompt text on stdin (`echo "..." | a0lite --isolated`), not `-p`.
- `pi-bolt -p --no-session` waits 2s on stdin if not redirected from `/dev/null`; always pass `< /dev/null`.
- `scripts/build-rules.js` forbids single quotes (`'`) in `reminder(DEFAULT_LEVEL)` because `.codex/hooks.json` wraps it in single quotes.
- `tests/check-doc-sync.py` checks exact `SAFETY` strings and `TLDR.md` byte size in `README.md` (`1,262 bytes`).
- Codex hooks stay off until trusted once in `/hooks` if a hook command string changes; this rollout changed only script contents, and `codex` live probes passed on both Macs.

## References
- Commit `70f17ae`: ruleset, Antigravity `PreInvocation`, opencode/Pi recency, generated files, tests, docs
- Commit `9ab5a15`: `HANDOFF.md` update
- `/Users/user/dev/TLDR/evals/runs/chat-r3.jsonl` (git-ignored raw 3-rep chat eval data on `studio`)
- `/Users/user/dev/TLDR/evals/runs/agentic-r3.jsonl` (git-ignored raw 2-rep agentic eval data on `studio`)
- `/Users/user/dev/TLDR/docs/HONEST-NUMBERS.md`
- `/Users/user/dev/TLDR/evals/README.md`
- `/Users/user/dev/TLDR/HANDOFF.md`

## Suggested skills
`/handoff-resume`, `/machines-and-harnesses`, `/finalize`
