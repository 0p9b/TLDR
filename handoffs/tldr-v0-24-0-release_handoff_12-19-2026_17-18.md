# Handoff: TLDR v0.24.0 release

- Created: 12-19-2026 17-18 New York
- Machine: studio + air
- Project: `~/dev/TLDR`
- Branch: main @ 2f021d8

## Current state

`v0.24.0` is released and no work is half done. It keeps only the levels `off`, `lite`, `full` and `ultra`, and the docs and website match. All eight agents on both Macs report TLDR as up to date. [HANDOFF.md](../HANDOFF.md) is the living record: it has the full state, the checks and the release steps. This file is a snapshot of one session.

## Done

- Removed every other level from the code, docs and website (`e28c3e6`).
- Rewrote the docs, issue templates and website text (`e28c3e6`).
- Released `v0.24.0` and updated both Macs.
- Added the documentation index, `docs/README.md`, and this file.

## Decisions

| Decision | Alternatives | Why |
|---|---|---|
| Four levels only | Keep the extra levels, or hide them | The maintainer wants nothing else offered |
| `full` stays the shipped default, and both Macs use `ultra` | Ship `ultra` to everyone | `ultra` is the maintainer's own setting, and it was only sampled in the evals |
| Public history stays as it is | Rewrite it | See "Open user gates" in `HANDOFF.md` |

## Next steps

1. On studio, review the open Dependabot pull requests for GitHub Actions: `gh pr list`. Merge only with the maintainer's approval.
2. On a Windows machine, run the piped `install.ps1` from `docs/INSTALL.md`, then record the result in `HANDOFF.md`.
3. Before you change the wording of the rules, agree on a new eval budget. The last one is used up.

## Blockers and open questions

- The Windows check needs a Windows machine. CI covers PowerShell, but not the piped script from GitHub.
- More evals need the maintainer's approval, because they cost money.

## Key files

Git syncs the repo between the Macs. Edit on one, push, then run `git pull --ff-only` on the other.

| Path | Machine | Why it matters |
|---|---|---|
| `HANDOFF.md` | both, by git | Full state, checks and release steps |
| `CLAUDE.md` | both, by git | Source layout and edit rules |
| `src/hooks/tldr-ruleset.js` | both, by git | The only place to edit the rules |
| `bin/lib/manifest.js` | both, by git | Shipped files and `PINNED_REF` |
| `docs/index.html` | both, by git | The whole website |
| `~/.tldr/install.json` | each Mac has its own | What is installed there |

## Gotchas

- A push to `main` reaches `npx` users and the website at once.
- An agent loads new rules when a new chat starts. Chats that were already open keep the old ones.
- The rest are under "Gotchas" in `HANDOFF.md`.

## References

- `CHANGELOG.md`, section `0.24.0`
- https://github.com/0p9b/TLDR/releases/tag/v0.24.0
- `docs/plans/2026-12-18-make-tldr-deeper-and-measured.md`

## Suggested skills

`handoff-resume` first, then `docs-resume` for the docs, `machines-and-harnesses` for work on both Macs, and `finalize` before you ship.
