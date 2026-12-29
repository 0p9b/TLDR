'use strict';
// Claude Code and Gemini CLI. Both are installed through their own CLI
// (`claude plugin …`, `gemini extensions …`).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { HOOK_FILES, REPO, SKILL_DIRS } = require('./manifest');
const { claudeHooksState, hasBadge, unwireClaudeHooks, wireClaudeHooks } = require('./claude-hooks');
const { fromClone } = require('./hook-scripts');
const { filesUnder } = require('./owned-files');

const PLUGIN = 'tldr@tldr';

// The CLI reads CLAUDE_CONFIG_DIR, so a folder other than its default has to be
// passed on for the plugin to land where the hooks do.
const spawnOpts = (dir) => (dir === path.join(os.homedir(), '.claude') && !process.env.CLAUDE_CONFIG_DIR
  ? undefined : { env: { ...process.env, CLAUDE_CONFIG_DIR: dir } });

// { installed, enabled, version, path } for the user-wide plugin.
function pluginState(ctx, dir) {
  const r = ctx.capture('claude', ['plugin', 'list', '--json'], spawnOpts(dir));
  try {
    const p = JSON.parse(r.stdout).find(x => x.id === PLUGIN && !/^(project|local)$/.test(x.scope || ''));
    return p ? { installed: true, enabled: p.enabled !== false, version: p.version, path: p.installPath } : { installed: false };
  } catch (_) { /* a CLI too old for --json */ }
  const text = ctx.capture('claude', ['plugin', 'list'], spawnOpts(dir));
  const installed = text.status === 0 && /tldr/i.test(text.stdout || '');
  return { installed, enabled: installed };
}

// The plugin carries no version of its own, so Claude Code names it by commit.
// Compare the files with this copy instead. Git can check them out with CRLF.
function pluginIsCurrent(ctx, plugin) {
  if (!plugin.path || !ctx.repoRoot) return true;
  const ours = [
    ...fromClone(ctx.repoRoot, HOOK_FILES, path.join(plugin.path, 'src', 'hooks')),
    ...SKILL_DIRS.flatMap(n => filesUnder(path.join(ctx.repoRoot, 'skills', n), path.join(plugin.path, 'skills', n))),
  ];
  const text = (body) => body.toString('utf8').replace(/\r\n/g, '\n');
  return ours.every(([p, body]) => {
    try { return text(fs.readFileSync(p)) === text(body); } catch (_) { return false; }
  });
}

const pluginIsOn = (ctx, dir) => {
  const plugin = ctx.hasCmd('claude') ? pluginState(ctx, dir) : {};
  return !!(plugin.installed && plugin.enabled);
};

// True when the plugin is there and on afterwards. Records the outcome.
function installPlugin(ctx, dir) {
  const run = (...args) => ctx.io.run('claude', ['plugin', ...args], spawnOpts(dir)).status === 0;
  if (!ctx.hasCmd('claude')) {
    if (ctx.io.dryRun) ctx.skip('claude', 'claude CLI not found, so the plugin would not be installed');
    else ctx.fail('claude', 'claude CLI not found, so the plugin was not installed');
    return false;
  }
  const before = pluginState(ctx, dir);
  if (!before.installed) {
    const ok = run('marketplace', 'add', REPO) && run('install', PLUGIN);
    if (ok) ctx.done('claude');
    else ctx.fail('claude', 'claude plugin install failed');
    return ok;
  }
  if (ctx.opts.force || ctx.opts.recorded || !pluginIsCurrent(ctx, before)) {
    if (run('marketplace', 'update', 'tldr') && run('update', PLUGIN)) ctx.done('claude');
    else ctx.fail('claude', 'claude plugin update failed');
  } else {
    ctx.note('  TLDR plugin already installed (use --force to update it)');
    ctx.skip('claude', 'plugin already installed');
  }
  if (!before.enabled) ctx.note(`  the plugin is turned off; to turn it on: claude plugin enable ${PLUGIN}`);
  return before.enabled;
}

const claude = {
  dirs: (prov, ctx) => [ctx.configDir],

  async install(ctx, prov, dir) {
    const { opts, note, say } = ctx;
    const pluginHooks = opts.hooksOnly ? pluginIsOn(ctx, dir) : installPlugin(ctx, dir);
    if (!opts.withHooks) return;
    if (pluginHooks && !opts.withStatusline && !hasBadge(dir)) {
      // The plugin brings its own hooks; a second set would send TLDR twice.
      if (claudeHooksState(ctx, dir) !== 'absent') {
        note('  the plugin has its own hooks; removing the separate ones');
        unwireClaudeHooks(ctx, dir);
      }
      if (opts.hooksOnly) {
        note('  the TLDR plugin is installed and has its own hooks; nothing to add');
        ctx.skip('claude-hooks', 'the plugin has its own hooks');
      }
      return;
    }
    say(pluginHooks ? '  → installing the statusline badge' : '  → installing hooks (--with-hooks)');
    try {
      await wireClaudeHooks(ctx, dir, { hooks: !pluginHooks });
      ctx.done(pluginHooks ? 'claude-statusline' : 'claude-hooks');
    } catch (e) {
      ctx.warn(`  hook install failed: ${e.message}`);
      ctx.fail('claude-hooks', e.message);
    }
  },

  uninstall(ctx, prov, dir) {
    const { io, note, ok } = ctx;
    unwireClaudeHooks(ctx, dir);
    if (ctx.opts.hooksOnly && pluginIsOn(ctx, dir)) {
      note('  the TLDR plugin stays; to remove it: claude plugin uninstall ' + PLUGIN);
      return;
    }
    clearState(io, dir);
    if (ctx.opts.hooksOnly || !ctx.hasCmd('claude')) return;
    const run = (...args) => io.run('claude', ['plugin', ...args], spawnOpts(dir)).status === 0 && !io.dryRun;
    if (!pluginState(ctx, dir).installed) note('  claude plugin not installed — skipping');
    else if (run('uninstall', PLUGIN)) ok('  removed claude plugin');
    const markets = ctx.capture('claude', ['plugin', 'marketplace', 'list'], spawnOpts(dir));
    if (!io.dryRun && !(markets.status === 0 && /\btldr\b/i.test(markets.stdout || ''))) {
      note('  claude plugin marketplace not present — skipping');
    } else if (run('marketplace', 'remove', 'tldr')) {
      ok('  removed claude plugin marketplace');
    }
  },

  status(ctx, prov, dir) {
    const hooks = claudeHooksState(ctx, dir);
    const plugin = ctx.hasCmd('claude') ? pluginState(ctx, dir) : { installed: false };
    const parts = [['hooks', hooks]];
    if (plugin.installed) {
      parts.push([`plugin ${plugin.version || ''}`.trim(), pluginIsCurrent(ctx, plugin) ? 'installed' : 'stale']);
      if (!plugin.enabled) parts.push(['plugin turned off', 'edited']);
      else if (hooks !== 'absent') parts.push(['plugin and separate hooks both active', 'stale']);
    }
    return parts;
  },
};

// The remembered levels: the last one used, and one file per chat. They live
// beside the agent's config.
function clearState(io, dir) {
  for (const name of ['.tldr-active', '.tldr-sessions', '.tldr-statusline-suffix']) {
    const p = path.join(dir, name);
    if (fs.existsSync(p)) io.rm(p);
  }
}

const extensionInstalled = (ctx) => {
  const r = ctx.capture('gemini', ['extensions', 'list']);
  return r.status === 0 && /tldr/i.test(r.stdout || '');
};

const gemini = {
  dirs: () => [os.homedir()],

  install(ctx) {
    const there = extensionInstalled(ctx);
    if (there && !ctx.opts.force && !ctx.opts.recorded) {
      ctx.note('  TLDR extension already installed (use --force to update it)');
      ctx.skip('gemini', 'extension already installed');
      return;
    }
    const args = there ? ['update', 'tldr'] : ['install', `https://github.com/${REPO}`];
    if (ctx.io.run('gemini', ['extensions', ...args]).status === 0) ctx.done('gemini');
    else ctx.fail('gemini', `gemini extensions ${args[0]} failed`);
  },

  uninstall(ctx) {
    if (!ctx.hasCmd('gemini')) return;
    if (extensionInstalled(ctx)) ctx.io.run('gemini', ['extensions', 'uninstall', 'tldr']);
    else ctx.note('  gemini extension not installed — skipping');
  },

  status: (ctx) => [['extension', ctx.hasCmd('gemini') && extensionInstalled(ctx) ? 'installed' : 'absent']],
};

module.exports = { claude, gemini, clearState, pluginState };
