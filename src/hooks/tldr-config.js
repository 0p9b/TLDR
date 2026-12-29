#!/usr/bin/env node
// TLDR — shared configuration resolver
//
// Resolution order for default mode:
//   1. TLDR_DEFAULT_MODE environment variable
//   2. Nearest project .tldr/config.json or .tldr.json defaultMode
//   3. User config defaultMode field:
//      - $XDG_CONFIG_HOME/tldr/config.json (any platform, if set)
//      - ~/.config/tldr/config.json (macOS / Linux fallback)
//      - %APPDATA%\\tldr\\config.json (Windows fallback)
//   4. Built-in default (ultra)

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const { DEFAULT_LEVEL, LEVELS } = require('./tldr-ruleset');

const VALID_MODES = ['off', ...LEVELS];

// app is the config-dir basename: 'tldr' for the hook stack, 'opencode' for
// the opencode plugin (which resolves the same XDG/APPDATA shape).
function getConfigDir(app = 'tldr') {
  if (process.env.XDG_CONFIG_HOME) {
    return path.join(process.env.XDG_CONFIG_HOME, app);
  }
  if (process.platform === 'win32') {
    return path.join(
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      app
    );
  }
  return path.join(os.homedir(), '.config', app);
}

const SET = (mode) => ({ action: 'set', mode });
const CLEAR = { action: 'clear' };

// Level argument of /tldr <arg> -> change, or null for an unknown arg (the
// flag is never overwritten on a typo).
function argToChange(arg) {
  if (!arg) {
    const mode = getDefaultMode();
    return SET(mode === 'off' ? DEFAULT_LEVEL : mode);
  }
  if (arg === 'off' || arg === 'stop' || arg === 'disable') return CLEAR;
  if (VALID_MODES.includes(arg)) return SET(arg);
  return null;
}

// Match a direct request rather than searching prose or code for trigger words.
function naturalChange(prompt) {
  let request = prompt.replace(/\s+/g, ' ')
    // Allow feedback followed by a polite request: "Too short. Please stop TLDR."
    .replace(/^(?:that|this|it|your|too) [a-z0-9 ',-]+[.!] (?=please )/, '')
    .replace(/^(?:ok|okay|hey)[,!]? /, '');
  const polite = /^(?:(?:can|could|would) you|please) /.test(request);
  request = request.replace(/^(?:(?:can|could|would) you|i want (?:you )?to) /, '')
    .replace(/^(?:please|just|now),? /, '');
  if (polite) request = request.replace(/\?$/, '');

  // A second task may follow a command. Don't guess between competing levels.
  const tail = /[,;] | (?:and|then) /.exec(request);
  if (tail) {
    if (/\b(?:or|tldr|normal mode)\b/.test(request.slice(tail.index))) return null;
    request = request.slice(0, tail.index);
  }
  request = request.replace(/[.!]$/, '').replace(/ (?:please|now|thanks|for this chat|from now on)$/, '');

  if (/^(?:stop|disable|deactivate|turn off) (?:using |talking like )?(?:the )?tldr(?: mode)?$/.test(request) ||
      /^(?:turn|switch) (?:the )?tldr(?: mode)? off$/.test(request) ||
      /^tldr(?: mode)?[,:]? (?:please )?(?:off|stop)$/.test(request) ||
      /^(?:(?:back|switch|go|return) to )?normal mode$/.test(request)) return CLEAR;

  if (/^(?:activate|enable|turn on|start|talk like) (?:the )?tldr(?: mode)?$/.test(request) ||
      /^(?:(?:turn|switch) (?:the )?)?tldr(?: mode)? on$/.test(request) ||
      request === 'tldr mode') return argToChange('');
  return null;
}

// Shared by the hooks, opencode and Pi. A leading command takes precedence
// over natural-language examples in its arguments. Unknown levels do nothing.
function parseModeChange(promptRaw, { unwrapQuotes = false, commandTemplate = false } = {}) {
  let prompt = String(promptRaw || '').trim().toLowerCase();
  if (!prompt) return null;

  // Only opencode opts in: `run` adds literal quotes, and the TUI sends the
  // expanded command template, which itself mentions "stop tldr".
  if (unwrapQuotes) {
    const wrapped = /^(["'])([\s\S]*)\1$/.exec(prompt);
    if (wrapped) prompt = wrapped[2].trim();
  }
  if (commandTemplate) {
    const tpl = /^the user ran \/tldr with: "([\s\S]*?)"(?:\r?\n|$)/.exec(prompt);
    if (tpl) prompt = `/tldr ${tpl[1]}`.trim();
  }

  // Codex calls a skill with "$tldr"; marketplace commands use "/tldr:tldr".
  const command = /^(?:\/tldr(?::tldr)?|\$tldr)(?:\s+(\S+)|$)/.exec(prompt);
  if (command) return argToChange(command[1]?.replace(/^([a-z]+)[,;]$/, '$1'));

  // "tldr ultra" or "tldr mode ultra", as the whole message.
  const named = /^tldr(?:\s+mode)?\s+([a-z-]+)\s*[.!]*$/.exec(prompt);
  return (named && argToChange(named[1])) || naturalChange(prompt);
}

// Where the mode flag (.tldr-active) lives for the current agent. One chain
// for every hook, plugin and reader:
//   --config-dir=<dir>  >  TLDR_CONFIG_DIR  >  CLAUDE_CONFIG_DIR  >  fallback
// `fallback` defaults to ~/.claude; Pi passes its own agent dir.
function resolveFlagDir({ argv = process.argv, env = process.env, fallback } = {}) {
  const hit = argv.find(a => typeof a === 'string' && a.startsWith('--config-dir='));
  return (hit ? hit.slice('--config-dir='.length) : '')
    || env.TLDR_CONFIG_DIR
    || env.CLAUDE_CONFIG_DIR
    || fallback
    || path.join(os.homedir(), '.claude');
}

function flagPath(opts) {
  return path.join(resolveFlagDir(opts), '.tldr-active');
}

// Remove the flag. unlink never follows a symlink, so a planted link is removed
// without touching its target. Silent on any error — the flag is best-effort.
function clearFlag(p) {
  try { fs.unlinkSync(p); } catch (e) { /* missing or unremovable */ }
}

function getConfigPath() {
  return path.join(getConfigDir(), 'config.json');
}

function* repoConfigPaths(start) {
  try {
    let dir = path.resolve(start || process.cwd());
    const candidates = ['.tldr/config.json', '.tldr.json'];
    for (let i = 0; i < 64; i++) {
      for (const rel of candidates) {
        const p = path.join(dir, rel);
        try {
          const st = fs.lstatSync(p);
          if (st.isSymbolicLink() || !st.isFile()) continue;
          yield p;
        } catch (e) {
          if (e.code !== 'ENOENT') debugSkipped(p);
        }
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  } catch (e) {
    // cwd/fs failure → no repo config
  }
}

function findRepoConfigPath(start) {
  return repoConfigPaths(start).next().value || null;
}

function debugSkipped(source) {
  if (process.env.TLDR_DEBUG === '1') {
    process.stderr.write(`[tldr] skipping invalid or unreadable default mode in ${source}\n`);
  }
}

function validMode(value, source) {
  const mode = typeof value === 'string' && value.toLowerCase();
  if (VALID_MODES.includes(mode)) return mode;
  debugSkipped(source);
  return null;
}

function readModeFromConfigFile(configPath) {
  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    return validMode(config?.defaultMode, configPath);
  } catch (e) {
    if (e.code !== 'ENOENT') debugSkipped(configPath);
    return null;
  }
}

// The effective default level and where it came from: the env var name, a
// config file path, or 'built-in'.
function defaultModeSource() {
  const envMode = process.env.TLDR_DEFAULT_MODE;
  if (envMode) {
    const mode = validMode(envMode, 'TLDR_DEFAULT_MODE');
    if (mode) return { mode, source: 'TLDR_DEFAULT_MODE' };
  }
  for (const file of repoConfigPaths()) {
    const mode = readModeFromConfigFile(file);
    if (mode) return { mode, source: file };
  }
  const user = getConfigPath();
  const mode = readModeFromConfigFile(user);
  if (mode) return { mode, source: user };
  return { mode: DEFAULT_LEVEL, source: 'built-in' };
}

function getDefaultMode() {
  return defaultModeSource().mode;
}

// Symlink-safe flag file write.
// Uses O_NOFOLLOW where available, writes atomically via temp + rename with
// 0600 permissions. Protects against local attackers replacing the predictable
// flag path (~/.claude/.tldr-active) with a symlink to clobber other files.
//
// When the parent directory is itself a symlink (legitimate pattern: ~/.claude
// symlinked to another drive or shared config dir), resolves through to the
// real path and verifies ownership on Unix (uid match). This allows e.g.
//   ln -s /opt/shared-claude-config ~/.claude
// while still refusing attacker-planted symlinks pointing to dirs owned by
// another user.
//
// On Windows, uid checks are unavailable — falls back to verifying the resolved
// path lives under the user's home directory.
//
// The flag file itself must never be a symlink (that's the actual clobber vector).
//
// Set TLDR_DEBUG=1 to emit stderr diagnostics when flag writes are refused.
//
// Silent-fails on any filesystem error — the flag is best-effort.
function safeWriteFlag(flagPath, content) {
  const debug = process.env.TLDR_DEBUG === '1';
  try {
    const flagDir = path.dirname(flagPath);
    fs.mkdirSync(flagDir, { recursive: true });

    // When the parent directory is a symlink, resolve it and verify ownership.
    // This allows legitimate symlinked ~/.claude dirs while still refusing
    // attacker-planted symlinks pointing at dirs owned by another user.
    let realFlagDir;
    try {
      const lstat = fs.lstatSync(flagDir);
      if (lstat.isSymbolicLink()) {
        realFlagDir = fs.realpathSync(flagDir);
        const realStat = fs.statSync(realFlagDir);
        if (!realStat.isDirectory()) {
          if (debug) process.stderr.write(`[tldr] safeWriteFlag: symlink target ${realFlagDir} is not a directory\n`);
          return;
        }
        if (typeof process.getuid === 'function') {
          if (realStat.uid !== process.getuid()) {
            if (debug) process.stderr.write(`[tldr] safeWriteFlag: symlink target ${realFlagDir} owned by uid ${realStat.uid}, not current user ${process.getuid()}\n`);
            return;
          }
        } else {
          const home = os.homedir();
          const normalizedReal = path.resolve(realFlagDir);
          const normalizedHome = path.resolve(home);
          if (!normalizedReal.toLowerCase().startsWith(normalizedHome.toLowerCase() + path.sep) &&
              normalizedReal.toLowerCase() !== normalizedHome.toLowerCase()) {
            if (debug) process.stderr.write(`[tldr] safeWriteFlag: symlink target ${normalizedReal} is outside home directory ${normalizedHome}\n`);
            return;
          }
        }
      } else {
        realFlagDir = flagDir;
      }
    } catch (e) {
      return;
    }

    // The flag file itself must never be a symlink (that's the actual clobber vector).
    const realFlagPath = path.join(realFlagDir, path.basename(flagPath));
    try {
      if (fs.lstatSync(realFlagPath).isSymbolicLink()) return;
    } catch (e) {
      if (e.code !== 'ENOENT') return;
    }

    // Use high-resolution time + pid + random for the temp name inside the protected dir.
    // Combined with O_EXCL | O_NOFOLLOW this is resistant to the symlink clobber attack.
    const tempPath = path.join(realFlagDir, `.tldr-active.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}`);
    const O_NOFOLLOW = typeof fs.constants.O_NOFOLLOW === 'number' ? fs.constants.O_NOFOLLOW : 0;
    const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | O_NOFOLLOW;
    let fd;
    try {
      fd = fs.openSync(tempPath, flags, 0o600);
      fs.writeSync(fd, String(content));
      try { fs.fchmodSync(fd, 0o600); } catch (e) { /* best-effort on Windows */ }
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }
    fs.renameSync(tempPath, realFlagPath);
  } catch (e) {
    // Silent fail — flag is best-effort
  }
}

// Symlink-safe, size-capped, whitelist-validated flag file read.
// Symmetric with safeWriteFlag: refuses symlinks at the target, caps the read,
// and rejects anything that isn't a known mode. Returns null on any anomaly.
//
// Without this, a local attacker with write access to ~/.claude/ could replace
// the flag with a symlink to ~/.ssh/id_rsa (or any user-readable secret). Every
// reader — statusline, per-turn reinforcement — would slurp that content and
// either echo it to the terminal or inject it into model context.
//
// MAX_FLAG_BYTES is a hard cap. A level name is at most 5 bytes;
// 64 leaves slack without enabling exfil.
const MAX_FLAG_BYTES = 64;

function readFlag(flagPath) {
  try {
    let st;
    try {
      st = fs.lstatSync(flagPath);
    } catch (e) {
      return null;
    }
    if (st.isSymbolicLink() || !st.isFile()) return null;
    if (st.size > MAX_FLAG_BYTES) return null;

    const O_NOFOLLOW = typeof fs.constants.O_NOFOLLOW === 'number' ? fs.constants.O_NOFOLLOW : 0;
    const flags = fs.constants.O_RDONLY | O_NOFOLLOW;
    let fd;
    let out;
    try {
      fd = fs.openSync(flagPath, flags);
      const buf = Buffer.alloc(MAX_FLAG_BYTES);
      const n = fs.readSync(fd, buf, 0, MAX_FLAG_BYTES, 0);
      out = buf.slice(0, n).toString('utf8');
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }

    const raw = out.trim().toLowerCase();
    if (!VALID_MODES.includes(raw)) return null;
    return raw;
  } catch (e) {
    return null;
  }
}

module.exports = { parseModeChange, getDefaultMode, defaultModeSource, getConfigDir, resolveFlagDir, flagPath, clearFlag, getConfigPath, findRepoConfigPath, VALID_MODES, safeWriteFlag, readFlag };
