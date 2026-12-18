# TLDR — opencode plugin

Keeps the TLDR level of every chat and adds that level's rules to the system
prompt. The level logic is shared with the other agents
([`tldr-session.js`](../../hooks/tldr-session.js)); `plugin.js` only maps
opencode's hooks onto it.

## What this ships

| File | Role |
|---|---|
| `plugin.js` | ESM module. Default-exports an opencode `Plugin` factory. |
| `package.json` | Marks the folder as ESM so Bun loads `plugin.js` correctly. |
| `commands/*.md` | The `/tldr` slash-command template. |

`bin/install.js --only opencode` copies these to
`~/.config/opencode/plugins/tldr/`, together with `tldr-session`, `tldr-config`
and `tldr-ruleset` from `src/hooks/`. Those three are CommonJS, so they are
renamed to `.cjs` in this ESM folder. The installer also adds the plugin to
`opencode.json` and the default rules to `~/.config/opencode/AGENTS.md`.

## What it does

- `event` with type `session.created`: a new chat starts at your default level.
- `chat.message`: changes the level on `/tldr <level>` (typed, or expanded from
  the command template) and on phrases such as "stop tldr" or "normal mode".
- `experimental.chat.system.transform`: adds the rules of the chat's level to
  every request. Rules already in `AGENTS.md` are not added twice. When the chat
  is off, it tells the model to ignore the ones in `AGENTS.md`.

Each chat keeps its own level in `~/.config/opencode/.tldr-sessions/`. The last
level used in any chat is in `~/.config/opencode/.tldr-active`.

## What it does not do

- **No statusline badge.** opencode has no statusline a plugin can write to.
- **No plain `require()` of the shared files.** opencode's compiled Bun rejects
  it, and `import()` of a CommonJS file gives an empty module, so `plugin.js`
  evaluates them by hand. If that ever fails, the rules in `AGENTS.md` still
  apply.

## Why no separate npm package

The plugin reuses files from this repository. Shipping it from here avoids a
second release cycle and an npm name clash.
