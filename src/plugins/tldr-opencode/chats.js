// What plugin.js (opencode v1) and index.js (opencode v2) share: loading the
// CommonJS level logic, and opening it for opencode's config dir.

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

export const openChats = () => createSession({
  dir: getConfigDir('opencode'),
  // `opencode run` wraps the message in quotes, and a typed "/tldr ultra"
  // arrives as the expanded command file.
  parse: (text) => parseModeChange(text, { unwrapQuotes: true, commandTemplate: true }),
});
