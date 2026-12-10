# HANDOFF

## Status

Finalize audit 2026-11-20: phases 0 to 6 run; `npm test` passes on the audited head.

## Done

- Base commit at session start: `be6825c` (`feat(installer): make the statusline badge opt-in`).

## Current state

- Written: this `HANDOFF.md`, the `AGENTS.md` pointer, and the `@AGENTS.md` import in `CLAUDE.md`.
- Shipped: `583a53d` (graph + handoff) and `4372fbb` (gitignore) reached `origin/main` on 2026-11-19. Later commits on `origin/main`: `b879253` (statusline test fix), `bcea6eb` (untrack `graphify-out/`), `dda119a` and `3dfa544` (HANDOFF edits).
- Externally verified: no. Everything here ran locally.

## Verified and not verified

- Verified on `3dfa544`: `npm test` exits 0 and all test suites pass. The earlier failure in `tests/test_activate_run.js` was fixed by `b879253`.

## Open user gates

- Public history at `583a53d` still holds `graphify-out/` and a local home path. Decision: leave it; no history rewrite.

## Next steps

None.

## How to run and test

```bash
npm test                 # node tests/run-all.mjs; all suites pass on 3dfa544
```
