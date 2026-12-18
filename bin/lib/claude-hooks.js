'use strict';
// Standalone Claude Code hooks: the scripts in <config>/hooks/tldr/ and our
// entries in <config>/settings.json. Only for people without the Claude plugin,
// which brings its own hooks; with both, every prompt would get TLDR twice.

const fs = require('fs');
const path = require('path');
const SETTINGS = require('./settings');
const { editConfig, pruneConfig, readConfig } = require('./json-config');
const { fromClone, fromRelease, writeScripts } = require('./hook-scripts');
const { IS_WIN, hasCmd } = require('./process');
const { CLAUDE_HOOK_MARKERS, HOOK_FILES, LEGACY_FLAT_HOOK_FILES } = require('./manifest');

const scriptsDir = (dir) => path.join(dir, 'hooks', 'tldr');
const settingsFile = (dir) => path.join(dir, 'settings.json');

const EVENTS = [
  { event: 'SessionStart', script: 'tldr-activate.js', statusMessage: 'Loading tldr mode...' },
  { event: 'UserPromptSubmit', script: 'tldr-mode-tracker.js', statusMessage: 'Tracking tldr mode...' },
];

const handlersOf = (settings, event) => {
  const groups = settings.hooks && settings.hooks[event];
  return (Array.isArray(groups) ? groups : []).flatMap(g => (g && Array.isArray(g.hooks) ? g.hooks : []));
};
const runs = (h, script) => !!h && typeof h.command === 'string' && h.command.includes(script);

// Point our entry at `command`, keeping its place and any timeout the user set.
// Extra copies from older installers go.
function setHook(settings, { event, script, statusMessage }, command) {
  const ours = handlersOf(settings, event).filter(h => runs(h, script));
  if (!ours.length) {
    SETTINGS.addCommandHook(settings, event, { command, marker: script, timeout: 5, statusMessage });
    return;
  }
  ours[0].command = command;
  const extra = new Set(ours.slice(1));
  if (!extra.size) return;
  settings.hooks[event] = settings.hooks[event].filter(g => {
    if (!g || !Array.isArray(g.hooks) || !g.hooks.some(h => extra.has(h))) return true;
    g.hooks = g.hooks.filter(h => !extra.has(h));
    return g.hooks.length > 0;
  });
}

const statusLineCommand = (settings) => {
  const s = settings.statusLine;
  return typeof s === 'string' ? s : (s && typeof s.command === 'string' ? s.command : '');
};
const hasBadge = (dir) => isOurStatusLine(readConfig(settingsFile(dir)).data);
// Ours only when it runs nothing but our script. A user's own line that calls
// the badge among other things is theirs.
const isOurStatusLine = (settings) =>
  /^\s*(bash|sh|pwsh|powershell)\b[^;&|]*tldr-statusline\.(sh|ps1)["']?\s*$/.test(statusLineCommand(settings));

function badgeCommand(dir) {
  if (!IS_WIN) return `bash "${path.join(scriptsDir(dir), 'tldr-statusline.sh')}"`;
  // Bypass the execution policy so it runs without RemoteSigned.
  const host = hasCmd('pwsh') ? 'pwsh' : 'powershell';
  return `${host} -NoProfile -ExecutionPolicy Bypass -File "${path.join(scriptsDir(dir), 'tldr-statusline.ps1')}"`;
}

// Scripts that installs up to v0.21.0 put straight into <config>/hooks/. The
// package.json there is ours only if it says exactly what we wrote.
function removeFlatScripts({ io, note }, dir, keep = () => false) {
  const flat = path.join(dir, 'hooks');
  const there = LEGACY_FLAT_HOOK_FILES.filter(f => fs.existsSync(path.join(flat, f)));
  if (!there.some(f => f !== 'package.json')) return;
  for (const f of there) {
    const p = path.join(flat, f);
    if (keep(f) || (f === 'package.json' && !isOurPackageJson(p))) continue;
    if (io.unlink(p) && !io.dryRun) note(`  removed ${p}`);
  }
}

function isOurPackageJson(p) {
  try { return JSON.stringify(JSON.parse(fs.readFileSync(p, 'utf8'))) === '{"type":"commonjs"}'; }
  catch (_) { return false; }
}

// Install the scripts and settings.json entries. `hooks: false` wires only the
// statusline badge. Throws with the reason when nothing could be wired; by then
// nothing has been written.
async function wireClaudeHooks(ctx, dir, { hooks = true } = {}) {
  const { io, note, warn, opts, repoRoot } = ctx;
  const file = settingsFile(dir);
  const { state } = readConfig(file);
  if (state === 'broken') {
    warn('  settings.json unparseable; will not touch it. Edit manually then re-run.');
    throw new Error('settings.json unparseable');
  }
  if (state === 'not-object') {
    warn('  settings.json is not a JSON object; leaving it untouched.');
    throw new Error('settings.json is not a JSON object');
  }

  const files = repoRoot
    ? fromClone(repoRoot, HOOK_FILES, scriptsDir(dir))
    : await fromRelease(io, HOOK_FILES, scriptsDir(dir));
  writeScripts(io, files);
  if (!IS_WIN) io.run('chmod', ['755', path.join(scriptsDir(dir), 'tldr-statusline.sh')]);
  io.report(`  installed: ${scriptsDir(dir)}/`);

  let foreignStatusLine = false;
  const result = editConfig(file, (settings) => {
    if (hooks) {
      for (const e of EVENTS) setHook(settings, e, `"${process.execPath}" "${path.join(scriptsDir(dir), e.script)}"`);
    } else {
      for (const marker of CLAUDE_HOOK_MARKERS) SETTINGS.removeTldrHooks(settings, marker);
    }
    if (isOurStatusLine(settings) || (opts.withStatusline && !settings.statusLine)) {
      settings.statusLine = { ...(typeof settings.statusLine === 'object' ? settings.statusLine : {}), type: 'command', command: badgeCommand(dir) };
    } else if (settings.statusLine) {
      foreignStatusLine = true;
    }
    // Claude Code ignores the whole file if one hook in it is malformed.
    SETTINGS.validateHookFields(settings, warn);
  }, { io, note, mode: 0o600 });

  if (foreignStatusLine && opts.withStatusline) {
    io.report('  NOTE: existing statusline detected — TLDR badge NOT added.');
    io.report('        See src/hooks/README.md to add the badge to your existing statusline.');
  }
  io.report(result === 'written' ? `  hooks wired in ${file}` : `  hooks already wired in ${file} (file untouched)`);
  // A statusline of the user's own may call the old badge path.
  removeFlatScripts(ctx, dir, (f) => foreignStatusLine && f.startsWith('tldr-statusline'));
}

// Take out our entries and scripts. Returns true when there was anything.
function unwireClaudeHooks(ctx, dir) {
  const { io, note, ok, warn } = ctx;
  const file = settingsFile(dir);
  let count = 0;
  const result = pruneConfig(file, {
    holds: (s) => isOurStatusLine(s) || Object.keys(s.hooks || {}).some(ev =>
      handlersOf(s, ev).some(h => CLAUDE_HOOK_MARKERS.some(m => runs(h, m)))),
    prune: (s) => {
      for (const marker of CLAUDE_HOOK_MARKERS) count += SETTINGS.removeTldrHooks(s, marker);
      if (isOurStatusLine(s)) delete s.statusLine;
    },
  }, { io, note, mode: 0o600 });
  if (result === 'broken' || result === 'not-object') {
    warn(`  ${file} could not be read; remove any TLDR hook entries in it yourself`);
  } else if (result !== 'absent' && !io.dryRun) {
    ok(`  removed ${count} TLDR hook entr${count === 1 ? 'y' : 'ies'} from settings.json`);
  }
  const scripts = scriptsDir(dir);
  const had = fs.existsSync(scripts);
  if (had) {
    if (io.rm(scripts) && !io.dryRun) note(`  removed ${scripts}`);
    io.rmdirIfEmpty(path.dirname(scripts));
  }
  removeFlatScripts(ctx, dir);
  return had || result !== 'absent';
}

// 'installed' | 'stale' | 'absent'
function claudeHooksState(ctx, dir) {
  const { data } = readConfig(settingsFile(dir));
  const wired = EVENTS.filter(e => handlersOf(data, e.event).some(h => runs(h, e.script)));
  if (!wired.length) return 'absent';
  const current = EVENTS.every(e => handlersOf(data, e.event).some(h => runs(h, path.join(scriptsDir(dir), e.script))));
  const same = !ctx.repoRoot || fromClone(ctx.repoRoot, HOOK_FILES, scriptsDir(dir))
    .every(([p, body]) => { try { return fs.readFileSync(p).equals(body); } catch (_) { return false; } });
  return current && same ? 'installed' : 'stale';
}

module.exports = { wireClaudeHooks, unwireClaudeHooks, claudeHooksState, hasBadge };
