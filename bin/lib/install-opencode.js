'use strict';
// opencode: the plugin, the /tldr command, the skill, the fenced ruleset in
// AGENTS.md and the plugin entry in opencode.json(c).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { clearState } = require('./install-claude');
const { editConfig, pruneConfig, readConfig } = require('./json-config');
const { filesUnder, ownedState, putOwned, removeDir, removeRetired } = require('./owned-files');
const RULES = require('./rules-file');
const {
  OPENCODE_COMMAND_FILES, OPENCODE_PLUGIN_FILES, OPENCODE_PLUGIN_REL, RETIRED_OPENCODE_FILES, RETIRED_SKILL_DIRS, SESSION_MODULES, SKILL_DIRS,
} = require('./manifest');

function opencodeConfigDir() {
  if (process.env.XDG_CONFIG_HOME) return path.join(process.env.XDG_CONFIG_HOME, 'opencode');
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'opencode');
  return path.join(os.homedir(), '.config', 'opencode');
}

function files(ctx, dir) {
  const src = path.join(ctx.repoRoot, 'src', 'plugins', 'tldr-opencode');
  const plugin = path.join(dir, 'plugins', 'tldr');
  const read = (...p) => fs.readFileSync(path.join(...p));
  return [
    ...OPENCODE_PLUGIN_FILES.map(f => [path.join(plugin, f), read(src, f)]),
    // .cjs because the plugin folder is "type": "module", where a plain .js
    // would load as ESM and break the plugin's require().
    ...SESSION_MODULES.map(f => [path.join(plugin, f.replace(/\.js$/, '.cjs')), read(ctx.repoRoot, 'src', 'hooks', f)]),
    ...OPENCODE_COMMAND_FILES.map(f => [path.join(dir, 'commands', f), read(src, 'commands', f)]),
    ...SKILL_DIRS.flatMap(n => filesUnder(path.join(ctx.repoRoot, 'skills', n), path.join(dir, 'skills', n))),
  ];
}

const retired = (dir) => [...RETIRED_OPENCODE_FILES, ...RETIRED_SKILL_DIRS.map(n => `skills/${n}`)]
  .map(f => path.join(dir, f));

const configs = (dir) => ['opencode.json', 'opencode.jsonc'].map(f => path.join(dir, f));
// opencode reads either name. Use the one the user has, so we never create a
// second file that hides theirs.
function configFile(dir) {
  const [json, jsonc] = configs(dir);
  return fs.existsSync(jsonc) && !fs.existsSync(json) ? jsonc : json;
}
// opencode v2 renamed the key to `plugins` and loads every folder in plugins/
// by itself, so there it needs no entry; v1's entry would only log a warning.
const isV2 = (cfg) => Array.isArray(cfg.plugins);
const holds = (cfg) => Array.isArray(cfg.plugin) && cfg.plugin.includes(OPENCODE_PLUGIN_REL);

function dropEntry(cfg) {
  cfg.plugin = cfg.plugin.filter(p => p !== OPENCODE_PLUGIN_REL);
  if (!cfg.plugin.length) delete cfg.plugin;
}

const opencode = {
  needsClone: true,
  dirs: () => [opencodeConfigDir()],

  install(ctx, prov, dir) {
    const { io, note, opts, warn } = ctx;
    putOwned(ctx, files(ctx, dir));
    if (removeRetired(ctx, retired(dir))) io.rmdirIfEmpty(path.join(dir, 'agents'));
    RULES.writeFencedRuleset(path.join(dir, 'AGENTS.md'), ctx.repoRoot, { io, force: opts.force, note, level: RULES.effectiveLevel() });
    const file = configFile(dir);
    const result = editConfig(file, (cfg) => {
      if (isV2(cfg)) { if (holds(cfg)) dropEntry(cfg); return; }
      if (holds(cfg)) return;
      cfg.plugin = [...(Array.isArray(cfg.plugin) ? cfg.plugin : []), OPENCODE_PLUGIN_REL];
    }, { io, note, mode: 0o600 });
    if (result === 'broken' || result === 'not-object') {
      warn(`  ${file} unparseable; will not touch it. Edit manually then re-run.`);
      throw new Error('opencode.json unparseable');
    }
    if (result === 'written') io.report(`  patched: ${file}`);
    ctx.done(prov.id);
  },

  uninstall(ctx, prov, dir) {
    const { io, note, ok, warn } = ctx;
    for (const file of configs(dir)) {
      const result = pruneConfig(file, {
        holds,
        prune: dropEntry,
      }, { io, note, mode: 0o600 });
      if (result === 'broken') warn(`  ${file} could not be read; remove ${OPENCODE_PLUGIN_REL} from it yourself`);
      else if (result !== 'absent' && result !== 'not-object' && !io.dryRun) ok(`  pruned TLDR entries from ${file}`);
    }
    removeDir(ctx, path.join(dir, 'plugins', 'tldr'));
    for (const f of OPENCODE_COMMAND_FILES) {
      const p = path.join(dir, 'commands', f);
      if (fs.existsSync(p)) io.unlink(p);
    }
    for (const n of SKILL_DIRS) removeDir(ctx, path.join(dir, 'skills', n));
    if (removeRetired(ctx, retired(dir))) io.rmdirIfEmpty(path.join(dir, 'agents'));
    RULES.stripFencedRuleset(path.join(dir, 'AGENTS.md'), { io, note });
    clearState(io, dir);
  },

  applyLevel(ctx, prov, dir, level) {
    RULES.writeFencedRuleset(path.join(dir, 'AGENTS.md'), ctx.repoRoot, { io: ctx.io, note: ctx.note, level });
    return true;
  },

  status(ctx, prov, dir) {
    const cfgs = configs(dir).map(f => readConfig(f).data);
    const parts = [
      ['rules', RULES.rulesetState(path.join(dir, 'AGENTS.md'), ctx.repoRoot)],
      ['files', ownedState(ctx.entry, files(ctx, dir))],
    ];
    if (cfgs.some(holds)) parts.push(['plugin entry', cfgs.some(isV2) ? 'stale' : 'installed']);
    else if (!cfgs.some(isV2)) parts.push(['plugin entry', 'absent']);
    return parts;
  },
};

module.exports = { opencode, opencodeConfigDir };
