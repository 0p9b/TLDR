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
const LEVEL = require('./level');

// Same marker the hooks print; a literal copy keeps this working when bin/lib
// is copied out without src/.
const RULES_MARK = (() => {
  try { return require('../../src/hooks/tldr-ruleset').RULES_MARK; }
  catch (_) { return 'TLDR MODE ACTIVE — level: '; }
})();
const MARK_RE = /TLDR MODE ACTIVE — level: \w+/;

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

function checkHook(prov, dir, cfgRel, format, trust, eff) {
  const id = prov.id;
  const hints = [trust, `tldr install --only ${id}`].filter(Boolean);
  const cfgPath = path.join(dir, cfgRel);
  if (!findActivate(readConfig(cfgPath).data)) return fail(`no TLDR activate hook in ${cfgPath}`, hints);
  const script = path.join(dir, 'hooks', 'tldr', 'tldr-activate.js');
  if (!fs.existsSync(script)) return fail(`hook script missing: ${script}`, hints);
  const r = runHook(script, format);
  if (r.error && r.error.code === 'ETIMEDOUT') return fail('hook timed out after 3s', hints);
  if (r.error) return fail(`hook could not run: ${r.error.message}`, hints);
  if (r.status !== 0) return fail(`hook exited ${r.status}${r.stderr ? `: ${r.stderr.trim().split('\n')[0]}` : ''}`, hints);
  const text = envelopeText(r.stdout);
  if (eff.mode === 'off') {
    if (text.includes(RULES_MARK)) return fail('hook printed rules while the default level is off', hints);
    if (text === '' || text === 'OK') return pass('hook ran, off by default');
    return fail(`hook printed unexpected output: ${text.slice(0, 60)}`, hints);
  }
  const m = text.match(MARK_RE);
  if (m) return pass(`hook ran: ${m[0]}`);
  return fail('hook ran but printed no TLDR rules', hints);
}

// Parts other than hooks that are stale or missing mean files need updating.
function filesBroken(parts) {
  return parts.some(([part, state]) => part !== 'hooks' && (state === 'stale' || state === 'missing'));
}

function checkInstall({ prov, dir, parts, state }, eff) {
  if (state === 'missing') return fail(`recorded, but its files are gone (${dir})`, [`tldr install --only ${prov.id}`]);
  const n = prov.native;
  if (prov.id === 'claude') {
    const hooks = parts.find(([p]) => p === 'hooks');
    if (hooks && hooks[1] !== 'absent') return checkHook(prov, dir, 'settings.json', null, null, eff);
    if (parts.some(([p]) => p.startsWith('plugin '))) return skip('plugin hooks run inside Claude Code, not executed');
  }
  if (n && n.hooks) {
    if (filesBroken(parts)) return fail('files need an update', [`tldr update`, `tldr install --only ${prov.id}`]);
    const style = STYLES[n.hooks.style] || {};
    return checkHook(prov, dir, n.hooks.file, style.format || null, n.hooks.trust || null, eff);
  }
  const extension = (n && n.piExtension) || prov.id === 'opencode';
  if (filesBroken(parts)) return fail('files need an update', [`tldr update`, `tldr install --only ${prov.id}`]);
  if (extension) return skip(`${n && n.piExtension ? 'Pi extension' : 'opencode plugin'} loads inside the agent, not executed`);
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
    const res = checkInstall(inst, eff);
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
