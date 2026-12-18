// TLDR — opencode plugin
//
// Tracks the TLDR level of every chat and adds that level's rules to the system
// prompt. The level logic is shared with the other agents (tldr-session.js);
// this file only maps opencode's hooks onto it:
//   - event (event.type === 'session.created'): a new chat starts
//   - chat.message: look for "/tldr <level>" and "stop tldr"
//   - experimental.chat.system.transform: add the rules, before every request
//
// opencode has no 'session.created' or 'tui.prompt.append' hook keys; those are
// event types, delivered through the single `event` handler.
//
// Installed layout:
//   ~/.config/opencode/plugins/tldr/
//   ├── package.json
//   ├── plugin.js              ← this file
//   └── tldr-*.cjs             ← copies of src/hooks/tldr-{session,config,ruleset}.js
//
// The default level's rules are also in ~/.config/opencode/AGENTS.md, so they
// hold even if this plugin doesn't load. They are not added a second time.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));

// The shared modules are CommonJS. Installed, they sit next to this file as
// .cjs, because this directory's package.json says "type": "module". In the
// source tree they are in src/hooks/.
//
// They are evaluated by hand, NOT by the module loader: opencode runs plugins
// inside a compiled Bun binary where require() of files on disk is rejected
// ("require() async module is unsupported") and import() of a CJS file yields
// an empty namespace. createRequire() still finds node's built-ins there.
const builtin = createRequire(import.meta.url);
const loaded = new Map();
function load(name) {
  if (loaded.has(name)) return loaded.get(name).exports;
  const installed = join(here, `${name}.cjs`);
  const file = existsSync(installed) ? installed : join(here, '..', '..', 'hooks', `${name}.js`);
  const mod = { exports: {} };
  loaded.set(name, mod);
  const requireFrom = (id) => (id.startsWith('./') ? load(id.slice(2)) : builtin(id));
  new Function('module', 'exports', 'require', '__dirname', '__filename',
    readFileSync(file, 'utf8').replace(/^#![^\n]*\n/, ''))(mod, mod.exports, requireFrom, dirname(file), file);
  return mod.exports;
}

const { getConfigDir, parseModeChange } = load('tldr-config');
const { createSession } = load('tldr-session');

export const TldrPlugin = async (_ctx) => {
  const session = createSession({
    dir: getConfigDir('opencode'),
    // `opencode run` wraps the message in quotes, and a typed "/tldr ultra"
    // arrives as the expanded command file.
    parse: (text) => parseModeChange(text, { unwrapQuotes: true, commandTemplate: true }),
  });
  // `opencode run` creates its chat before plugins receive events, so the
  // default level has to be in place already.
  session.start();

  // Older opencode versions don't say which chat a request belongs to; the one
  // that last got a message is the best guess.
  let lastChat;

  return {
    event: async ({ event } = {}) => {
      if (event?.type !== 'session.created') return;
      const info = event.properties?.info || {};
      // A subagent works for the chat that started it and takes its level.
      if (info.parentID) session.adopt({ sessionId: info.id, from: info.parentID });
      else session.start({ sessionId: info.id, source: 'startup' });
    },

    // The return value is ignored; what matters is the recorded level.
    'chat.message': async (input, output) => {
      lastChat = input?.sessionID || lastChat;
      for (const part of output?.parts || []) {
        if (part?.type === 'text' && part.text) session.prompt({ sessionId: lastChat, text: part.text });
      }
    },

    // opencode expects output.system (a string[]) to be changed in place.
    'experimental.chat.system.transform': async (input, output) => {
      if (!Array.isArray(output?.system)) return;
      const text = session.system({
        sessionId: input?.sessionID || lastChat,
        systemPrompt: output.system.join('\n'),
      });
      if (text) output.system.push(text);
    },
  };
};

export default TldrPlugin;
