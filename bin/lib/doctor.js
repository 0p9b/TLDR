'use strict';
// `tldr doctor`: checks that installed hooks and files still work. Read-only:
// it never writes to the agent folders. Hook scripts run with `{}` on stdin
// and a throwaway --config-dir, so the session flag they save lands in a temp
// folder that is removed again.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { findInstalls } = require('./dispatch');
const { readConfig } = require('./json-config');
const { STYLES } = require('./agent-hooks');
const { pluginState } = require('./install-claude');
const { probePi, probeOpencodeV1, probeOpencodeV2 } = require('./doctor-probes');
const { skillFile, skillPresent } = require('./install-skills');
const LEVEL = require('./level');

// Same marker the hooks print; a literal copy keeps this working when bin/lib
// is copied out without src/.
const RULES_MARK = (() => {
  try { return require('../../src/hooks/tldr-ruleset').RULES_MARK; }
  catch (_) { return 'TLDR MODE ACTIVE — level: '; }
})();
const MARK_RE = /TLDR MODE ACTIVE — level: \w+/;
const PLUGIN_ID = 'tldr@tldr';

// The first string anywhere in the hook config that runs tldr-activate.js.
function findActivate(v) {
  if (typeof v === 'string') return v.includes('tldr-activate.js') ? v : null;
  if (Array.isArray(v)) {
    for (const x of v) { const r = findActivate(x); if (r) return r; }
  } else if (v && typeof v === 'object') {
    for (const x of Object.values(v)) { const r = findActivate(x); if (r) return r; }
  }
  return null;
}

// The context text inside whichever envelope the hook printed.
function envelopeText(out) {
  const raw = String(out || '').trim();
  if (!raw) return '';
  try {
    const j = JSON.parse(raw);
    if (j && typeof j === 'object') {
      const t = j.additional_context ?? j.additionalContext ??
        (j.hookSpecificOutput && j.hookSpecificOutput.additionalContext) ??
        (Array.isArray(j.injectSteps) && j.injectSteps[0] && j.injectSteps[0].ephemeralMessage);
      if (typeof t === 'string') return t;
    }
  } catch (_) { /* raw text output */ }
  return raw;
}

function runHook(script, format) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-doctor-'));
  try {
    const args = [script, `--config-dir=${tmp}`];
    if (format) args.push(`--format=${format}`);
    return spawnSync(process.execPath, args, { input: '{}', encoding: 'utf8', timeout: 3000 });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const pass = (detail) => ({ verdict: 'pass', detail });
const skip = (detail) => ({ verdict: 'skip', detail });
const fail = (detail, hints = []) => ({ verdict: 'fail', detail, hints });

// The verdict for whatever text a hook or plugin injected.
function judgeText(text, eff, hints, what = 'hook') {
  if (eff.mode === 'off') {
    if (text.includes(RULES_MARK)) return fail(`${what} printed rules while the default level is off`, hints);
    if (text.trim() === '' || text.trim() === 'OK') return pass(`${what} ran, off by default`);
    return fail(`${what} printed unexpected output: ${text.slice(0, 60)}`, hints);
  }
  const m = text.match(MARK_RE);
  if (m) return pass(`${what} ran: ${m[0]}`);
  return fail(`${what} ran but printed no TLDR rules`, hints);
}

function judgeRun(r, eff, hints, what = 'hook') {
  if (r.error && r.error.code === 'ETIMEDOUT') return fail(`${what} timed out after 3s`, hints);
  if (r.error) return fail(`${what} could not run: ${r.error.message}`, hints);
  if (r.status !== 0) return fail(`${what} exited ${r.status}${r.stderr ? `: ${r.stderr.trim().split('\n')[0]}` : ''}`, hints);
  return judgeText(envelopeText(r.stdout), eff, hints, what);
}

function checkHook(prov, dir, cfgRel, format, trust, eff) {
  const id = prov.id;
  const hints = [trust, `tldr install --only ${id}`].filter(Boolean);
  const cfgPath = path.join(dir, cfgRel);
  if (!findActivate(readConfig(cfgPath).data)) return fail(`no TLDR activate hook in ${cfgPath}`, hints);
  const script = path.join(dir, 'hooks', 'tldr', 'tldr-activate.js');
  if (!fs.existsSync(script)) return fail(`hook script missing: ${script}`, hints);
  return judgeRun(runHook(script, format), eff, hints);
}

function checkProbe(res, eff, hints, what) {
  if (!res.ok) return fail(`${what} failed: ${res.detail}`, hints);
  return judgeText(res.text, eff, hints, what);
}

// Parts other than hooks that are stale or missing mean files need updating.
function filesBroken(parts) {
  return parts.some(([part, state]) => part !== 'hooks' && (state === 'stale' || state === 'missing'));
}

function checkInstall({ prov, dir, parts, state }, eff, ctx) {
  if (state === 'missing') return fail(`recorded, but its files are gone (${dir})`, [`tldr install --only ${prov.id}`]);
  // A rules file is always-on for the agent that reads it: at `off` any TLDR
  // block in it still turns TLDR on, even when the hooks print nothing.
  const rules = parts.find(([p]) => p === 'rules');
  if (rules && rules[1] === 'stale') {
    return fail(
      eff.mode === 'off' ? 'rules file still turns TLDR on' : `rules file is not at ${eff.mode}`,
      [`tldr config default ${eff.mode}`, `tldr install --only ${prov.id} --force`]
    );
  }
  const n = prov.native;
  const reinstall = `tldr install --only ${prov.id} --force`;
  if (prov.id === 'claude') {
    const hooks = parts.find(([p]) => p === 'hooks');
    if (hooks && hooks[1] !== 'absent') return checkHook(prov, dir, 'settings.json', null, null, eff);
    if (!parts.some(([p]) => p.startsWith('plugin '))) return pass('files up to date');
    const skipMsg = 'plugin hooks run inside Claude Code, not executed';
    if (!ctx || !ctx.hasCmd('claude')) return skip(skipMsg);
    const plugin = pluginState(ctx, dir);
    if (!plugin.installed || !plugin.enabled || !plugin.path) return skip(skipMsg);
    const script = path.join(plugin.path, 'src', 'hooks', 'tldr-activate.js');
    if (!fs.existsSync(script)) return fail(`plugin hook missing: ${script}`, ['tldr update', `claude plugin update ${PLUGIN_ID}`]);
    return judgeRun(runHook(script, null), eff, ['tldr update', `claude plugin update ${PLUGIN_ID}`], 'plugin hook');
  }
  if (n && n.hooks) {
    if (filesBroken(parts)) return fail('files need an update', [`tldr update`, `tldr install --only ${prov.id} --force`]);
    const style = STYLES[n.hooks.style] || {};
    return checkHook(prov, dir, n.hooks.file, style.format || null, n.hooks.trust || null, eff);
  }
  if (filesBroken(parts)) return fail('files need an update', [`tldr update`, `tldr install --only ${prov.id} --force`]);
  if (n && n.piExtension) {
    const file = path.join(dir, 'extensions', 'tldr', 'index.js');
    if (!fs.existsSync(file)) return fail(`extension missing: ${file}`, [reinstall]);
    return checkProbe(probePi(file, eff.mode), eff, [reinstall], 'extension');
  }
  if (prov.id === 'opencode') {
    const v2 = ['opencode.json', 'opencode.jsonc']
      .some((f) => Array.isArray(readConfig(path.join(dir, f)).data?.plugins));
    const file = path.join(dir, 'plugins', 'tldr', v2 ? 'index.js' : 'plugin.js');
    if (!fs.existsSync(file)) return fail(`plugin missing: ${file}`, [reinstall]);
    const res = (v2 ? probeOpencodeV2 : probeOpencodeV1)(file, eff.mode);
    return checkProbe(res, eff, [reinstall], v2 ? 'plugin (v2)' : 'plugin (v1)');
  }
  if (prov.profile) {
    const file = skillFile(prov);
    if (file && !skillPresent(file)) return fail(`skill missing: ${file}`, [reinstall]);
    return pass(file ? 'skill file present' : 'files up to date');
  }
  return pass('files up to date');
}

function doctorAll(ctx) {
  const { say, note, ok, warn } = ctx;
  say('🦉 TLDR doctor');
  const eff = LEVEL.effectiveDefault();
  note(`  default level: ${eff.mode} (${LEVEL.sourceText(eff.source)})`);
  const installs = findInstalls(ctx);
  if (!installs.length) {
    note('  not installed for any agent');
    return 0;
  }
  const counts = { pass: 0, fail: 0, skip: 0 };
  for (const inst of installs) {
    const res = checkInstall(inst, eff, ctx);
    counts[res.verdict]++;
    const label = inst.prov.label.padEnd(18);
    const word = res.verdict === 'skip' ? 'skip' : res.verdict;
    const line = `  ${label} ${word.padEnd(4)} ${res.detail}`;
    if (res.verdict === 'pass') ok(line);
    else if (res.verdict === 'fail') warn(line);
    else note(line);
    for (const h of res.hints || []) note(`  ${' '.repeat(23)}hint: ${h}`);
  }
  note('');
  note(`  ${counts.pass} passed, ${counts.fail} failed, ${counts.skip} not executed`);
  return counts.fail ? 1 : 0;
}

module.exports = { doctorAll, checkInstall, findActivate, envelopeText };
