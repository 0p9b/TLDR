'use strict';
// Agents with a global AGENTS.md-style rules file, a skills folder, or both:
// Codex, Pi, Grok, Antigravity, oh-my-pi, Cursor, Prime, dsh, ZCode, Vibe … All driven
// by the provider's `native` entry: { dir, env?, rules, skills, hooks?, piExtension? }.

const fs = require('fs');
const path = require('path');
const { STYLES, holdsOurs } = require('./agent-hooks');
const { fromClone, writeScripts } = require('./hook-scripts');
const { clearState } = require('./install-claude');
const { editConfig, pruneConfig, readConfig } = require('./json-config');
const { filesUnder, ownedState, putOwned, removeDir, removeRetired } = require('./owned-files');
const { expandHome } = require('./paths');
const RULES = require('./rules-file');
const { AGENT_HOOK_SCRIPTS, RETIRED_SKILL_DIRS, SKILL_DIRS } = require('./manifest');

// DSH_HOME and the like move an agent's folder.
const nativeDir = (n) => expandHome((n.env && process.env[n.env]) || n.dir);

// `rules: null`: the agent has no global rules file (cursor-agent reads only
// per-project ones). A `rules` value that is absolute or starts with $HOME
// points outside the agent's own dir (Warp reads ~/.agents/AGENTS.md).
const rulesFile = (n, dir) => {
  if (n.rules === null) return null;
  const r = n.rules || 'AGENTS.md';
  return path.isAbsolute(r) || r.startsWith('$HOME') ? expandHome(r) : path.join(dir, r);
};

// `skillsDir`: absolute skills folder when it is not <dir>/<skills>
// (Kilo: ~/.kilo/skills; Goose and Warp: the shared ~/.agents/skills).
const skillRoot = (n, dir) => (n.skillsDir ? expandHome(n.skillsDir) : path.join(dir, n.skills || 'skills'));

// `rulesMode: 'file'`: the agent loads standalone rule files from a folder
// (for example <dir>/rules/tldr.md) instead of one AGENTS.md. The file holds
// the ruleset alone, so it belongs to TLDR and is removed on uninstall.
function writeRuleFile(file, repoRoot, { io, note, level = RULES.effectiveLevel() }) {
  const body = RULES.rulesetBody(repoRoot, level);
  let existing = null;
  try { existing = fs.readFileSync(file, 'utf8'); } catch (_) { /* new file */ }
  if (existing === body) {
    note(`  ${file} already contains the current TLDR ruleset`);
    return;
  }
  io.atomicWrite(file, body, 0o644);
  io.report(existing === null ? `  installed: ${file}` : `  refreshed TLDR ruleset in ${file}`);
}

// At `off` no rule file should exist; any file left is stale.
function ruleFileState(file, repoRoot, level = RULES.effectiveLevel()) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (_) { return 'absent'; }
  if (level === 'off') return 'stale';
  return text === RULES.rulesetBody(repoRoot, level) ? 'installed' : 'stale';
}

function removeRuleFile(ctx, file) {
  const { io, note } = ctx;
  if (!fs.existsSync(file)) return false;
  const gone = io.unlink(file);
  if (gone) {
    note(`  removed ${file}`);
    io.rmdirIfEmpty(path.dirname(file));
  }
  return gone;
}

// An explicit user-owned TLDR block in Pi's home instructions takes priority.
// Pi, Pi-Bolt, Feynman and Pi Roam read the home file as a parent context file.
// The installer never writes to that file, even when it is a symlink. The
// block must carry the full current ruleset, not just the level marker.
const FLEET_BEGIN = '<!-- tldr:begin fleet-default -->';
const FLEET_END = '<!-- tldr:end fleet-default -->';
function piUsesHomeRules(n, repoRoot) {
  if (!n.piHomeRules || !repoRoot) return false;
  return RULES.fencedState(expandHome('$HOME/AGENTS.md'), FLEET_BEGIN, FLEET_END, RULES.rulesetBody(repoRoot, 'ultra')) === 'installed';
}

const skillFiles = (ctx, n, dir) => SKILL_DIRS.flatMap(name =>
  filesUnder(path.join(ctx.repoRoot, 'skills', name), path.join(skillRoot(n, dir), name)));
const retiredSkills = (n, dir) => RETIRED_SKILL_DIRS.map(name => path.join(skillRoot(n, dir), name));
// A folder of our own, so nothing here can collide with another tool's hooks.
const scriptsDir = (dir) => path.join(dir, 'hooks', 'tldr');
const extensionDir = (dir) => path.join(dir, 'extensions', 'tldr');

// Pi has no hook file: extensions are JS modules it registers itself, so let
// `pi install` write its settings. The shared modules live inside the extension
// because Pi warns about a global hooks/ folder.
function extensionFiles(ctx, dir) {
  return [
    ...filesUnder(path.join(ctx.repoRoot, 'src', 'plugins', 'tldr-pi'), extensionDir(dir)),
    ...fromClone(ctx.repoRoot, AGENT_HOOK_SCRIPTS, path.join(extensionDir(dir), 'lib')),
  ];
}

// Pi-Bolt is a build of Pi with the same folder and the same `install` command.
const piCommand = (ctx) => (!ctx.hasCmd('pi') && ctx.hasCmd('pi-bolt') ? 'pi-bolt' : 'pi');

function installPiExtension(ctx, dir) {
  const { io, warn } = ctx;
  const dest = extensionDir(dir);
  writeScripts(io, extensionFiles(ctx, dir));
  io.report(`  installed: ${dest}/`);
  const pi = piCommand(ctx);
  if (io.run(pi, ['install', dest]).status !== 0) {
    warn(`  \`${pi} install\` failed — register manually: ${pi} install ${dest}`);
    ctx.fail('pi-extension', `\`${pi} install\` failed`);
  }
}

function installAgentHooks(ctx, h, dir) {
  const { io, note, warn } = ctx;
  const style = STYLES[h.style];
  const cfgPath = path.join(dir, h.file);
  const before = readConfig(cfgPath);
  if (before.state === 'broken' || before.state === 'not-object') {
    warn(`  ${cfgPath} is not valid JSON; leaving it alone (hooks not wired)`);
    throw new Error(`${cfgPath} is not valid JSON`);
  }
  const q = JSON.stringify;
  const command = (script, extra = '') =>
    `${q(process.execPath)} ${q(path.join(scriptsDir(dir), script))} --config-dir=${q(dir)}${extra}`;
  const commands = {
    activate: command('tldr-activate.js', style.format ? ` --format=${style.format}` : ''),
    tracker: command('tldr-mode-tracker.js'),
  };
  style.build(JSON.parse(JSON.stringify(before.data)), commands); // throws on a shape we can't merge into

  writeScripts(io, fromClone(ctx.repoRoot, AGENT_HOOK_SCRIPTS, scriptsDir(dir)));
  // The value from before the first install; a later one must not replace it.
  const prior = style.priorFile && path.join(scriptsDir(dir), style.priorFile);
  if (prior && !fs.existsSync(prior)) io.atomicWrite(prior, style.priorState(before.data), 0o644);
  editConfig(cfgPath, (cfg) => { style.build(cfg, commands); }, { io, note, mode: 0o644 });
  io.report(`  hooks wired in ${cfgPath}`);
  if (h.trust) note(`  ${h.trust}`);
}

function uninstallAgentHooks(ctx, h, dir) {
  const { io, note, warn } = ctx;
  const style = STYLES[h.style];
  const cfgPath = path.join(dir, h.file);
  const prior = style.priorFile && path.join(scriptsDir(dir), style.priorFile);
  const result = pruneConfig(cfgPath, {
    holds: holdsOurs,
    tidy: style.tidy,
    prune: (cfg) => {
      style.prune(cfg);
      if (prior && fs.existsSync(prior)) style.restorePrior(cfg, fs.readFileSync(prior, 'utf8').trim());
    },
  }, { io, note, mode: 0o644 });
  if (result === 'broken') warn(`  ${cfgPath} could not be read; remove any TLDR hook entries in it yourself`);
  const pruned = result === 'pruned' || result === 'removed';
  if (pruned && !io.dryRun) note(`  pruned TLDR hooks from ${cfgPath}`);
  return pruned;
}

// ctx.done for the parts that came through; a part that fails is reported by
// name, so "installed" never covers for it.
function attempt(ctx, id, label, fn) {
  try { fn(); } catch (e) {
    ctx.warn(`  ${label} failed: ${e.message}`);
    ctx.fail(id, e.message);
  }
}

const native = {
  needsClone: true,
  dirs: ({ native: n }) => [...new Set([nativeDir(n), expandHome(n.dir)])],

  install(ctx, prov, dir) {
    const { io, note, opts } = ctx;
    const n = prov.native;
    const rules = rulesFile(n, dir);
    putOwned(ctx, skillFiles(ctx, n, dir));
    removeRetired(ctx, retiredSkills(n, dir));
    const level = RULES.effectiveLevel();
    if (piUsesHomeRules(n, ctx.repoRoot)) {
      note('  using TLDR rules in ~/AGENTS.md; local rules left alone');
    } else if (rules && n.rulesMode === 'file') {
      if (level === 'off') removeRuleFile(ctx, rules);
      else writeRuleFile(rules, ctx.repoRoot, { io, note, level });
    } else if (rules) {
      RULES.writeFencedRuleset(rules, ctx.repoRoot, { io, force: opts.force, note, level });
    } else {
      note(n.hooks && opts.withHooks
        ? '  no global rules file for this agent — always-on delivered via its sessionStart hook instead'
        : '  no global always-on rules file for this agent — skills installed');
    }
    ctx.done(prov.id);
    if (!opts.withHooks) return;
    if (n.hooks) attempt(ctx, `${prov.id}-hooks`, `hook wiring for ${prov.label}`, () => installAgentHooks(ctx, n.hooks, dir));
    if (n.piExtension) attempt(ctx, 'pi-extension', 'Pi extension install', () => installPiExtension(ctx, dir));
  },

  // Looks at every part, so an install cut short is cleaned up too.
  uninstall(ctx, prov, dir) {
    const { io, note, ok } = ctx;
    const n = prov.native;
    const rules = rulesFile(n, dir);
    const did = [];
    if (rules && n.rulesMode === 'file') did.push(removeRuleFile(ctx, rules));
    else if (rules) did.push(RULES.stripFencedRuleset(rules, { io, note }));
    for (const name of SKILL_DIRS) did.push(removeDir(ctx, path.join(skillRoot(n, dir), name)));
    did.push(removeRetired(ctx, retiredSkills(n, dir)));
    if (n.hooks) did.push(uninstallAgentHooks(ctx, n.hooks, dir));
    if (n.piExtension && fs.existsSync(extensionDir(dir))) {
      // Deleting the folder alone would leave Pi pointing at a missing package.
      io.run(piCommand(ctx), ['remove', extensionDir(dir)]);
      did.push(removeDir(ctx, extensionDir(dir)));
    }
    if (n.hooks || n.piExtension) { // older Pi installs used hooks/tldr/ as well
      did.push(removeDir(ctx, scriptsDir(dir)));
      if (did[did.length - 1]) io.rmdirIfEmpty(path.dirname(scriptsDir(dir)));
    }
    clearState(io, dir);
    if (did.some(Boolean) && !io.dryRun) ok(`  pruned TLDR entries for ${prov.label}`);
  },

  // `tldr config default`: bring the rules file in line with the new level.
  // Returns true when it changed or would change something.
  applyLevel(ctx, prov, dir, level) {
    const { io, note } = ctx;
    const n = prov.native;
    const rules = rulesFile(n, dir);
    if (!rules || piUsesHomeRules(n, ctx.repoRoot)) return false;
    if (n.rulesMode === 'file') {
      if (level === 'off') return removeRuleFile(ctx, rules);
      writeRuleFile(rules, ctx.repoRoot, { io, note, level });
      return true;
    }
    RULES.writeFencedRuleset(rules, ctx.repoRoot, { io, note, level });
    return true;
  },

  status(ctx, prov, dir) {
    const n = prov.native;
    // A shared skillsDir (Goose and Warp use ~/.agents/skills) means another
    // agent's install is visible here. Without a record or the agent's own
    // dir, there is nothing of this agent to report.
    if (!ctx.recorded && !fs.existsSync(dir)) return [['skill', 'absent']];
    const parts = [['skill', ownedState(ctx.entry, skillFiles(ctx, n, dir))]];
    if (piUsesHomeRules(n, ctx.repoRoot)) parts.push(['home rules', 'installed']);
    else if (rulesFile(n, dir) && n.rulesMode === 'file') parts.push(['rules', ruleFileState(rulesFile(n, dir), ctx.repoRoot)]);
    else if (rulesFile(n, dir)) parts.push(['rules', RULES.rulesetState(rulesFile(n, dir), ctx.repoRoot)]);
    if (n.hooks) {
      const wired = holdsOurs(readConfig(path.join(dir, n.hooks.file)).data);
      const scripts = ownedState(ctx.entry, fromClone(ctx.repoRoot, AGENT_HOOK_SCRIPTS, scriptsDir(dir)));
      // Hooks this agent was installed with should still be there.
      const without = ctx.recorded && ctx.entry.flags.withHooks ? 'missing' : 'absent';
      parts.push(['hooks', !wired ? without : scripts === 'installed' ? 'installed' : 'stale']);
    }
    if (n.piExtension) {
      const state = ownedState(ctx.entry, extensionFiles(ctx, dir));
      parts.push(['hooks', state === 'edited' ? 'stale' : state]);
    }
    return parts;
  },
};

module.exports = { native, nativeDir };
