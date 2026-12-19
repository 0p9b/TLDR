# TLDR — opencode plugin

Keeps the TLDR level of every chat and adds that level's rules to the system
prompt. The level logic is shared with the other agents
([`tldr-session.js`](../../hooks/tldr-session.js)); the two entry points only map
the hooks of opencode v1 and v2 onto it.

## What this ships

| File | Role |
|---|---|
| `plugin.js` | Entry point for opencode v1. Default-exports a `Plugin` factory. |
| `index.js` | Entry point for opencode v2. Default-exports `{ id, setup }`. |
| `chats.js` | Loads the shared level logic for both. |
| `package.json` | Marks the folder as ESM and names `index.js` as `main`, which is how v2 finds it. |
| `commands/*.md` | The `/tldr` slash-command template. |

`bin/install.js --only opencode` copies these to
`~/.config/opencode/plugins/tldr/`, together with `tldr-session`, `tldr-config`
and `tldr-ruleset` from `src/hooks/`. Those three are CommonJS, so they are
renamed to `.cjs` in this ESM folder. The installer also adds the
default rules to `~/.config/opencode/AGENTS.md`.

v1 needs the plugin named under `plugin` in `opencode.json`, so the installer
adds it. v2 loads every folder in `plugins/` by itself. A config with a
`plugins` array is a v2 config: the installer adds nothing to it and removes the
entry an older install left.

## What it does

On v1:

- `event` with type `session.created`: a new chat starts at your default level.
- `chat.message`: changes the level on `/tldr <level>` (typed, or expanded from
  the command template) and on phrases such as "stop tldr" or "normal mode".
- `experimental.chat.system.transform`: adds the rules of the chat's level to
  every request. Rules already in `AGENTS.md` are not added twice. When the chat
  is off, it tells the model to ignore the ones in `AGENTS.md`.

On v2:

- `session.hook('prompt')`: changes the level, as `chat.message` does on v1.
- `session.hook('context')`: adds the rules to every request. v2 does not tell a
  plugin about new chats, so the first prompt or request of a chat starts it. A
  subagent's chat takes the level of its parent.

Each chat keeps its own level in `~/.config/opencode/.tldr-sessions/`. The last
level used in any chat is in `~/.config/opencode/.tldr-active`.

## What it does not do

- **No statusline badge.** opencode has no statusline a plugin can write to.
- **No plain `require()` of the shared files.** opencode's compiled Bun rejects
  it, and `import()` of a CommonJS file gives an empty module, so `chats.js`
  evaluates them by hand. If that ever fails, the rules in `AGENTS.md` still
  apply.

## Why no separate npm package

The plugin reuses files from this repository. Shipping it from here avoids a
second release cycle and an npm name clash.
