# Contributing to TLDR

Small, focused pull requests merge fastest. For a larger change, open an [idea](https://github.com/0p9b/TLDR/issues/new/choose) first.

## Set up

You need Node 18 or newer and Python 3. The repository has no dependencies to install.

```bash
git clone https://github.com/0p9b/TLDR.git
cd TLDR
npm test
```

Tests use a temporary home folder, so they don't touch your own agents.

## Find the file to edit

| To change | Edit |
|---|---|
| The wording of the rules, at any level | `src/hooks/tldr-ruleset.js` |
| How a chat gets and keeps its level | `src/hooks/tldr-session.js` |
| The supported agents | `bin/lib/providers.js` |
| How an agent is installed | The matching file in `bin/lib/` |
| The website | `docs/index.html` |

`TLDR.md`, `commands/`, `skills/tldr/SKILL.md` and `src/rules/` are generated. Don't edit them by hand.

[`CLAUDE.md`](../CLAUDE.md) describes every module. [`GLOSSARY.md`](../GLOSSARY.md) defines the terms.

## Change the rules

1. Edit `src/hooks/tldr-ruleset.js`.
2. Write the generated files:

	```bash
	node scripts/build-rules.js
	```

3. Update `src/hooks/checksums.sha256`, as described in the next section.
4. Compare the new wording with the old one, as described in [`evals/README.md`](../evals/README.md). **This calls a real model and costs money.** `--max-usd` sets the limit. If you can't run it, say so in the pull request.

Show one reply before and after in the pull request. Every number in the docs must come from a real run of this repository's text.

## Change a hook

Regenerate the checksums after any edit in `src/hooks/`. The installer checks downloaded hooks against them.

```bash
cd src/hooks
shasum -a 256 $(awk '{print $2}' checksums.sha256) > /tmp/checksums && cp /tmp/checksums checksums.sha256
```

Follow these rules:

- A hook must never throw. An error there can stop the agent from starting a chat.
- Write level files with `safeWriteFlag()` from `tldr-config.js`. It refuses symlinks that another user could plant.
- Use `CLAUDE_CONFIG_DIR` when it is set. Never hardcode `~/.claude`.

## Add an agent

1. Add one row to `PROVIDERS` in `bin/lib/providers.js`:

	| Field | Value |
	|---|---|
	| `id` | A short name in lowercase, with hyphens |
	| `label` | The name people know |
	| `mech` | The install method that `--list` shows |
	| `detect` | How to find the agent, for example `command:goose` |
	| `native` | For an agent with its own rules file: `{ dir, rules, skills }` |
	| `profile` | For any other agent: its name in [vercel-labs/skills](https://github.com/vercel-labs/skills) |
	| `soft: true` | Only when detection is unreliable. People then install it with `--only`. |

2. Run `node bin/install.js --list` and check the row.
3. Try it without touching your own files:

	```bash
	HOME=$(mktemp -d) node bin/install.js --only <id> --dry-run
	```

4. Add the agent to [`docs/INSTALL.md`](../docs/INSTALL.md#supported-agents) and update the agent count there, and in `README.md`, `install.sh`, `CLAUDE.md`, `package.json` and `docs/index.html`. A test fails while a count or an id is missing.

## Change the installer

- Write files through `ctx.io`. `--dry-run` then works without extra code.
- Edit a user's JSON file only with `bin/lib/json-config.js`. It keeps comments and makes a backup.
- Keep installer logic out of `install.sh`. That script only copies the prompt.

## Open a pull request

1. Run `npm test`.
2. Add a line to `Unreleased` in [`CHANGELOG.md`](../CHANGELOG.md) if users will notice the change.
3. Keep one change per pull request, and say what changed and why.

Write docs in plain words. TLDR has no persona and no roleplay.
