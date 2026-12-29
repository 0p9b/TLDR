'use strict';
// The default level for `status` and `config default`. The resolver lives in
// src/hooks/tldr-config.js, shared with the hooks; a detached install without
// src/ falls back to the env var and the built-in level. Only the user config
// file is written here.

const fs = require('fs');
const os = require('os');
const path = require('path');

const MODES = ['off', 'lite', 'full', 'ultra'];
const BUILT_IN = 'ultra';

// Same location tldr-config.js reads: $XDG_CONFIG_HOME/tldr, %APPDATA%\tldr,
// ~/.config/tldr.
function userConfigPath() {
  let dir;
  if (process.env.XDG_CONFIG_HOME) dir = path.join(process.env.XDG_CONFIG_HOME, 'tldr');
  else if (process.platform === 'win32') dir = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'tldr');
  else dir = path.join(os.homedir(), '.config', 'tldr');
  return path.join(dir, 'config.json');
}

function hooksConfig() {
  try { return require(path.join(__dirname, '..', '..', 'src', 'hooks', 'tldr-config.js')); }
  catch (_) { return null; }
}

// { mode, source }: source is 'built-in', 'TLDR_DEFAULT_MODE', or a file path.
function effectiveDefault() {
  const hooks = hooksConfig();
  if (hooks && hooks.defaultModeSource) return hooks.defaultModeSource();
  const env = (process.env.TLDR_DEFAULT_MODE || '').toLowerCase();
  if (MODES.includes(env)) return { mode: env, source: 'TLDR_DEFAULT_MODE' };
  return { mode: BUILT_IN, source: 'built-in' };
}

function sourceText(source) {
  if (source === 'built-in') return 'built-in';
  if (source === 'TLDR_DEFAULT_MODE') return 'from TLDR_DEFAULT_MODE';
  return `from ${source}`;
}

// Sets defaultMode in the user config, keeping every other key. Throws on an
// unknown mode or a file that is not a JSON object, so a bad file is never
// overwritten.
function setDefaultMode(mode, io) {
  const m = String(mode || '').toLowerCase();
  if (!MODES.includes(m)) throw new Error(`unknown level: ${mode} (use ${MODES.join(', ')})`);
  const file = userConfigPath();
  let config = {};
  if (fs.existsSync(file)) {
    let parsed;
    try { parsed = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (_) { throw new Error(`${file} is not valid JSON; leaving it alone`); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`${file} is not a JSON object; leaving it alone`);
    }
    config = parsed;
  }
  config.defaultMode = m;
  io.mkdirp(path.dirname(file));
  io.atomicWrite(file, JSON.stringify(config, null, 2) + '\n', 0o644);
  return { file, mode: m };
}

module.exports = { MODES, BUILT_IN, userConfigPath, effectiveDefault, sourceText, setDefaultMode };
