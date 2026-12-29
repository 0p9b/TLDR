'use strict';
// Runs install, uninstall and status over the agents. Each agent has one
// adapter:
//   dirs(prov, ctx)            folders it may be installed in; the first is
//                              where a new install goes
//   install(ctx, prov, dir)    reports through ctx.done / skip / fail, or throws
//   uninstall(ctx, prov, dir)
//   status(ctx, prov, dir)     [[part, 'installed'|'edited'|'stale'|'missing'|'absent'], …]
//   needsClone                 install and status read files from the repo
// `ctx.entry` is the install record for that agent and folder; `ctx.recorded`
// says whether there was one already.

const { claude, gemini } = require('./install-claude');
const { hermes } = require('./install-hermes');
const { native } = require('./install-native');
const { opencode } = require('./install-opencode');
const { skills } = require('./install-skills');
const { openclaw } = require('./openclaw');
const { forgetMissing } = require('./owned-files');
const { PROVIDERS, isDetected } = require('./providers');
const { REPO } = require('./manifest');
const LEVEL = require('./level');

const BY_ID = { claude, gemini, opencode, openclaw, hermes };
const adapterFor = (prov) => BY_ID[prov.id] || (prov.native ? native : skills);

function scoped(ctx, prov, dir, opts = ctx.opts) {
  const entry = ctx.record.find(prov.id, dir);
  return { ...ctx, opts, entry: entry || { id: prov.id, dir, flags: {}, files: {} }, recorded: !!entry };
}

async function installOne(ctx, prov, dir, opts = ctx.opts) {
  const adapter = adapterFor(prov);
  ctx.results.detected++;
  ctx.say(`→ ${prov.label} detected`);
  const before = ctx.results.installed.length + ctx.results.skipped.length;
  const c = scoped(ctx, prov, dir, opts);
  if (adapter.needsClone && !ctx.repoRoot) {
    ctx.warn(`  ${prov.label} native install requires a local clone of the TLDR repo.`);
    ctx.note(`  Re-run from a clone: git clone https://github.com/${REPO} && cd TLDR && node bin/install.js --only ${prov.id}`);
    ctx.fail(prov.id, 'native install requires local repo clone');
  } else {
    try { await adapter.install(c, prov, dir); } catch (e) {
      const why = (e && e.message) || String(e);
      ctx.warn(`  ${prov.label} install failed: ${why}`);
      ctx.fail(prov.id, why);
    }
  }
  if (ctx.results.installed.length + ctx.results.skipped.length > before) {
    const entry = ctx.record.entry(prov.id, dir);
    entry.files = c.entry.files;
    entry.flags = { withHooks: opts.withHooks, withStatusline: opts.withStatusline || !!entry.flags.withStatusline };
    if (opts.hooksOnly) entry.flags.hooksOnly = true;
    if (!ctx.io.dryRun) forgetMissing(entry);
  }
  process.stdout.write('\n');
}

// Naming an agent with --only also skips detection: the user says it is there.
function wanted(ctx) {
  const { only } = ctx.opts;
  return PROVIDERS.filter(p => (only.length ? only.includes(p.id) : isDetected(p)));
}

async function installAll(ctx) {
  for (const prov of wanted(ctx)) await installOne(ctx, prov, adapterFor(prov).dirs(prov, ctx)[0]);
  ctx.record.save(ctx.io, ctx.version);
}

const foldersOf = (ctx, prov) => [...new Set([...ctx.record.dirs(prov.id), ...adapterFor(prov).dirs(prov, ctx)])];

// What is on this machine now: [{ prov, dir, flags, parts, state }].
function findInstalls(ctx) {
  const found = [];
  for (const prov of PROVIDERS) {
    const adapter = adapterFor(prov);
    if (adapter.needsClone && !ctx.repoRoot) continue;
    for (const dir of foldersOf(ctx, prov)) {
      const c = scoped(ctx, prov, dir);
      const parts = adapter.status(c, prov, dir);
      const has = (s) => parts.some(([, state]) => state === s);
      if (parts.every(([, state]) => state === 'absent' || state === 'missing')) {
        if (c.recorded) found.push({ prov, dir, flags: c.entry.flags, parts, state: 'missing', recorded: true });
        continue;
      }
      // Hooks are optional, so going without them is not a fault.
      const gap = parts.some(([part, state]) => state === 'absent' && part !== 'hooks');
      found.push({ prov, dir, flags: c.entry.flags, parts, state: has('stale') || has('missing') || gap ? 'stale' : has('edited') ? 'edited' : 'installed', recorded: c.recorded });
    }
  }
  return found;
}

// `tldr update`: put back exactly what is installed, with the options it was
// installed with. Agents that turned up since are named, not added.
async function reinstallAll(ctx) {
  const installs = findInstalls(ctx);
  for (const { prov, dir, flags, parts, recorded, state } of installs) {
    if (state === 'missing') {
      ctx.note(`  ${prov.label}: its TLDR files were removed, so leaving it out`);
      ctx.record.drop(prov.id, dir);
      continue;
    }
    const hooks = parts.some(([part, state]) => part === 'hooks' && state !== 'absent');
    await installOne(ctx, prov, dir, {
      ...ctx.opts,
      recorded: true,
      // Before the record existed, hooks on disk are the only sign of the choice.
      withHooks: recorded ? flags.withHooks !== false : hooks || prov.id === 'claude',
      withStatusline: !!flags.withStatusline,
      hooksOnly: !!flags.hooksOnly,
    });
  }
  ctx.record.save(ctx.io, ctx.version);
  const have = new Set(installs.map(i => i.prov.id));
  const extra = PROVIDERS.filter(p => !have.has(p.id) && isDetected(p));
  if (extra.length) {
    ctx.note(`  also found, without TLDR as far as we know: ${extra.map(p => p.label).join(', ')}`);
    ctx.note(`  to add them: tldr install --only ${extra.map(p => p.id).join(',')}`);
  }
}

// True when everything that should go is gone.
function uninstallAll(ctx) {
  const { io, note, ok, opts, record, say, warn } = ctx;
  say('🦉 TLDR uninstall');
  if (opts.dryRun) note('  (dry run — nothing will be removed)');
  let failed = 0;
  for (const prov of PROVIDERS) {
    if (opts.only.length && !opts.only.includes(prov.id)) continue;
    for (const dir of foldersOf(ctx, prov)) {
      const before = io.failures.length;
      try { adapterFor(prov).uninstall(scoped(ctx, prov, dir), prov, dir); } catch (e) {
        failed++;
        warn(`  ${prov.label} uninstall failed: ${(e && e.message) || e}`);
        continue;
      }
      if (io.failures.length === before) record.drop(prov.id, dir);
    }
  }
  record.save(io, ctx.version);
  process.stdout.write('\n');
  if (failed || io.failures.length) {
    warn('uninstall finished, but some things are still there (see above).');
    return false;
  }
  ok('uninstall done.');
  if (!opts.only.length) ok('a skill you added yourself with `npx skills add` stays; remove it with: npx skills remove tldr -g');
  return true;
}

const WORDS = {
  installed: 'up to date',
  edited: 'up to date, with your changes',
  stale: 'needs an update',
  missing: 'recorded, but its files are gone',
};

function statusAll(ctx) {
  const { note, ok, say, version } = ctx;
  say('🦉 TLDR status');
  note(`  this copy: ${version}${ctx.record.version ? `, last install: ${ctx.record.version}` : ''}`);
  const eff = LEVEL.effectiveDefault();
  note(`  default level: ${eff.mode} (${LEVEL.sourceText(eff.source)})`);
  if (eff.mode === 'off') note('  new chats start without TLDR; a bare /tldr uses ultra for that chat');
  if (!ctx.repoRoot) note('  run this from a clone to check every agent');
  const found = findInstalls(ctx);
  for (const { prov, dir, parts, state } of found) {
    const line = `  ${prov.label.padEnd(18)} ${WORDS[state]}`;
    (state === 'installed' || state === 'edited' ? ok : say)(line);
    const shown = parts.filter(([, s]) => s !== 'absent').map(([part, s]) => (s === 'installed' ? part : `${part} (${s})`));
    note(`  ${' '.repeat(18)} ${dir}${shown.length ? `: ${shown.join(', ')}` : ''}`);
  }
  const have = new Set(found.map(f => f.prov.id));
  const without = PROVIDERS.filter(p => !have.has(p.id) && isDetected(p));
  if (!found.length) note('  not installed for any agent');
  if (without.length) note(`  found without TLDR: ${without.map(p => `${p.label} (${p.id})`).join(', ')}`);
  if (found.some(f => f.state === 'stale' || f.state === 'missing')) note('  bring it up to date: tldr update, or tldr install --only <agent>');
}

// `tldr config default <level>`: rewrite every installed rules file to match
// the new default level (or strip the block at `off`). Through ctx.io, so a
// dry run only prints the plan.
function syncRulesLevel(ctx, level) {
  let touched = 0;
  for (const { prov, dir, parts, state } of findInstalls(ctx)) {
    if (state === 'missing') continue;
    if (!parts.some(([part]) => part === 'rules')) continue;
    const adapter = adapterFor(prov);
    if (!adapter.applyLevel) continue;
    try {
      if (adapter.applyLevel(ctx, prov, dir, level) !== false) touched++;
    } catch (e) {
      ctx.warn(`  ${prov.label}: rules file not updated: ${e.message}`);
      ctx.results.failed.push([prov.id, e.message]);
    }
  }
  return touched;
}

module.exports = { adapterFor, findInstalls, installAll, reinstallAll, uninstallAll, statusAll, syncRulesLevel };
