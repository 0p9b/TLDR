#!/usr/bin/env node
// TLDR installer: arguments, prompts and the summary. The work is in bin/lib/:
// providers.js says which agents there are, dispatch.js runs one adapter each.
//
//   Local clone: node bin/install.js [flags]
//   curl|bash:   install-full.sh → npx --allow-git=root -y github:0p9b/TLDR -- [flags]
//   Windows:     install.ps1 → the same
//
// Only Node's standard library, no npm dependencies.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const { createContext, detectRepoRoot, makeChalk } = require('./lib/context');
const { installAll, reinstallAll, statusAll, uninstallAll, syncRulesLevel } = require('./lib/dispatch');
const { REPO } = require('./lib/manifest');
const { expandHome } = require('./lib/paths');
const { PROVIDERS, isDetected } = require('./lib/providers');
const LEVEL = require('./lib/level');
const { doctorAll } = require('./lib/doctor');
const UPDATE = require('./lib/update');


// ── Subcommand peel ────────────────────────────────────────────────────────
// `tldr update|install|uninstall|list|status|config|doctor …` dispatches by first argv token.
// Bare flags with no subcommand keep install behavior (compat for
// `npx … -- --only claude` and `node bin/install.js --all`).
const SUBCOMMANDS = new Set(['update', 'install', 'uninstall', 'list', 'status', 'config', 'doctor']);

function peelCommand(argv) {
  // `npx … -- status`: some npx versions pass the `--` on.
  if (argv && argv[0] === '--') argv = argv.slice(1);
  if (!argv || argv.length === 0) return { command: 'install', argv: [] };
  const first = argv[0];
  if (SUBCOMMANDS.has(first)) {
    return { command: first, argv: argv.slice(1) };
  }
  return { command: 'install', argv };
}

// ── Argv ───────────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const opts = {
    dryRun: false, force: false, skipSkills: false,
    withHooks: 'auto',
    withStatusline: false, hooksOnly: false,
    all: false, minimal: false, listOnly: false, noColor: false,
    only: [], uninstall: false, nonInteractive: false,
    configDir: null, help: false, recorded: false,
  };
  // Records the explicit VALUE of any --with-*/--no-* toggle seen in the loop.
  // Applied AFTER --all/--minimal so an explicit toggle always wins, regardless
  // of flag order (e.g. `--all --no-hooks` and `--no-hooks --all` both mean
  // hooks OFF). --all/--minimal only set DEFAULTS.
  const explicitToggle = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '--dry-run': opts.dryRun = true; break;
      case '--force': opts.force = true; break;
      case '--skip-skills': opts.skipSkills = true; break;
      case '--with-hooks': opts.withHooks = true; explicitToggle.withHooks = true; break;
      case '--with-statusline': opts.withStatusline = true; break;
      // Claude Code's hooks without its plugin: what src/hooks/*install* ask for.
      case '--hooks-only': opts.hooksOnly = true; break;
      case '--no-hooks': opts.withHooks = false; explicitToggle.withHooks = false; break;
      case '--all': opts.all = true; break;
      case '--minimal': opts.minimal = true; break;
      case '--list': opts.listOnly = true; break;
      case '--no-color': opts.noColor = true; break;
      case '--uninstall': case '-u': opts.uninstall = true; break;
      case '--non-interactive': opts.nonInteractive = true; break;
      // Internal, for `tldr update`: redo the installs that are already here.
      case '--recorded': opts.recorded = true; opts.nonInteractive = true; break;
      case '-h': case '--help': opts.help = true; break;
      // POSIX end-of-options marker. Older curl|bash flows pipe `-- --only foo`
      // through npx; some npx versions forward the literal `--`. Accept and
      // ignore so we never regress on the headline install command.
      case '--': break;
      case '--only': {
        const v = argv[++i];
        if (!v) die('error: --only requires an argument');
        // Accept a comma-separated list (`--only claude,codex,opencode`) as
        // well as repeated flags, so a single-line install can name several
        // agents at once.
        const ids = v.split(',').map(s => s.trim()).filter(Boolean);
        // A separators-only value (`--only ,` / `--only '   '`) trims to an
        // empty list; treat it as an error rather than silently meaning "all".
        if (ids.length === 0) die('error: --only requires at least one agent id');
        for (const one of ids) {
          opts.only.push(one === 'aider' ? 'aider-desk' : one);
        }
        break;
      }
      case '--config-dir': {
        const v = argv[++i];
        if (!v || v.startsWith('--')) die('error: --config-dir requires a path');
        opts.configDir = expandHome(v);
        break;
      }
      default:
        die(`error: unknown flag: ${a}\nrun 'tldr --help' for usage`);
    }
  }
  if (opts.all && opts.minimal) die('error: --all and --minimal are mutually exclusive');
  if (opts.hooksOnly) {
    if (opts.only.some(id => id !== 'claude') || opts.minimal || explicitToggle.withHooks === false) {
      die('error: --hooks-only is for Claude Code hooks and nothing else');
    }
    opts.only = ['claude'];
    opts.withHooks = true;
  }
  if (opts.all) opts.withHooks = true;
  if (opts.minimal) opts.withHooks = false;
  // …then any EXPLICIT --with-*/--no-* toggle wins, regardless of order.
  for (const k of Object.keys(explicitToggle)) opts[k] = explicitToggle[k];
  if (opts.withHooks === 'auto') opts.withHooks = true;
  // Validate --only ids against the provider matrix.
  if (opts.only.length) {
    const knownIds = new Set(PROVIDERS.map(p => p.id));
    for (const id of opts.only) {
      if (!knownIds.has(id)) {
        die(`error: unknown agent: ${id}\n  see 'tldr --list' for valid ids`);
      }
    }
  }
  return opts;
}

function die(msg) { process.stderr.write(msg + '\n'); process.exit(2); }

// ── Env guards ─────────────────────────────────────────────────────────────
function checkWslWindowsNode() {
  if (process.platform !== 'win32') return;
  // Windows-Node executing inside WSL has homedir like /mnt/c/Users/... which
  // breaks every config-dir resolution. Detect and abort with a clear hint.
  if (process.env.WSL_DISTRO_NAME) {
    die('tldr: detected Windows Node.js running inside WSL.\n' +
        '         Install Linux-native Node inside your WSL distro and re-run there.\n' +
        '         (WSL_DISTRO_NAME=' + process.env.WSL_DISTRO_NAME + ')');
  }
  try {
    const v = fs.readFileSync('/proc/version', 'utf8').toLowerCase();
    if (v.includes('microsoft') || v.includes('wsl')) {
      die('tldr: detected Windows Node.js running inside WSL (/proc/version).\n' +
          '         Install Linux-native Node inside your WSL distro and re-run there.');
    }
  } catch (_) { /* /proc/version absent on real Windows — fine */ }
}

function checkNodeVersion() {
  const major = parseInt(process.versions.node.split('.')[0], 10);
  if (major < 18) die(`tldr: Node ${process.versions.node} too old. Need Node ≥18. https://nodejs.org`);
}

// ── Interactive prompt (TTY-only) ─────────────────────────────────────────
async function promptForOnly(detected) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return null;
  if (detected.length === 0) return null;
  process.stdout.write('\nDetected agents:\n');
  detected.forEach((p, i) => process.stdout.write(`  [${i + 1}] ${p.label}\n`));
  process.stdout.write('  [a] all   [q] quit\n');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ans = await new Promise(res => rl.question('Install which? (default: all) ', res));
  rl.close();
  const t = (ans || '').trim().toLowerCase();
  if (t === 'q') process.exit(0);
  // "all" returns the ids explicitly rather than null. null means "no filter",
  // which leaves opts.only empty — and soft-detected providers (qoder etc.) are
  // auto-skipped unless explicitly named, so they were listed in this menu,
  // confirmed by the user, then silently dropped. Seeing the list and saying
  // yes IS explicit opt-in. Non-TTY callers return early above and keep the
  // conservative auto-skip.
  if (t === '' || t === 'a' || t === 'all') return detected.map(p => p.id);
  const picks = t.split(/[\s,]+/).map(s => parseInt(s, 10)).filter(n => n >= 1 && n <= detected.length);
  if (picks.length === 0) return detected.map(p => p.id);
  return picks.map(n => detected[n - 1].id);
}

// ── --list ─────────────────────────────────────────────────────────────────
function printList(noColor) {
  const c = makeChalk(noColor);
  process.stdout.write(c.orange('🦉 TLDR provider matrix') + '\n\n');
  process.stdout.write(`  ${String('ID').padEnd(13)} ${String('AGENT').padEnd(22)} ${String('ACTIVATION').padEnd(14)} INSTALL MECHANISM\n`);
  process.stdout.write(`  ${String('--').padEnd(13)} ${String('-----').padEnd(22)} ---------- -----------------\n`);
  for (const p of PROVIDERS) {
    const activation = p.activation === 'session' ? '/tldr' : 'first message';
    process.stdout.write(`  ${String(p.id).padEnd(13)} ${String(p.label).padEnd(22)} ${activation.padEnd(14)} ${p.mech}\n`);
  }
  process.stdout.write('\n');
  process.stdout.write(c.dim('  Defaults: --with-hooks ON. --minimal turns hooks off.\n'));
}


// ── config ─────────────────────────────────────────────────────────────────
// `tldr config default <level>` writes defaultMode in the user config. The
// hooks read the same file; see src/hooks/tldr-config.js.
function configCommand(argv) {
  const opts = { dryRun: false, noColor: false };
  const rest = [];
  for (const a of argv) {
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--no-color') opts.noColor = true;
    else if (a === '--non-interactive') { /* accepted, nothing to ask */ }
    else if (a === '-h' || a === '--help') {
      process.stdout.write('usage: tldr config default <off|lite|full|ultra>\n');
      return 0;
    } else if (a.startsWith('-')) die(`error: unknown flag: ${a}\nrun 'tldr --help' for usage`);
    else rest.push(a);
  }
  if (rest[0] !== 'default' || rest.length !== 2) {
    die(`usage: tldr config default <${LEVEL.MODES.join('|')}>`);
  }
  const configDir = path.resolve(opts.configDir || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'));
  const ctx = createContext(opts, { configDir });
  let res;
  try { res = LEVEL.setDefaultMode(rest[1], ctx.io); }
  catch (e) { die(`error: ${e.message}`); }
  if (opts.dryRun) {
    ctx.note(`  default level would be ${res.mode} (${LEVEL.sourceText(res.file)})`);
    if (!ctx.repoRoot) ctx.note('  rules files not updated: run this from a clone');
    else syncRulesLevel(ctx, res.mode);
    return 0;
  }
  if (!ctx.repoRoot) {
    ctx.note('  rules files not updated: run this from a clone to change the installed agents');
  } else {
    syncRulesLevel(ctx, res.mode);
  }
  const eff = LEVEL.effectiveDefault();
  ctx.say(`default level: ${eff.mode}`);
  ctx.note(`  ${LEVEL.sourceText(eff.source)}`);
  ctx.note(`  saved to ${res.file}`);
  if (eff.source !== res.file) ctx.note('  a higher-priority setting overrides this file');
  if (eff.mode === 'off') ctx.note('  new chats start without TLDR; a bare /tldr uses ultra for that chat');
  return 0;
}

// ── doctor ─────────────────────────────────────────────────────────────────
// `tldr doctor`: runs the installed hooks and checks the installed files.
// Read-only; see bin/lib/doctor.js.
function doctorCommand(argv) {
  const opts = { dryRun: false, noColor: false };
  let configDirArg = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-color') opts.noColor = true;
    else if (a === '--non-interactive') { /* accepted, nothing to ask */ }
    else if (a === '--config-dir') { if (i + 1 >= argv.length) die('error: --config-dir requires a value'); configDirArg = argv[++i]; }
    else if (a.startsWith('--config-dir=')) configDirArg = a.slice('--config-dir='.length);
    else if (a === '-h' || a === '--help') {
      process.stdout.write('usage: tldr doctor [--config-dir <path>]\n');
      return 0;
    } else if (a.startsWith('-')) die(`error: unknown flag: ${a}\nrun 'tldr --help' for usage`);
    else die(`error: unexpected argument: ${a}\nrun 'tldr --help' for usage`);
  }
  const configDir = path.resolve(configDirArg ? expandHome(configDirArg) : (process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')));
  return doctorAll(createContext(opts, { configDir }));
}

// ── Help ───────────────────────────────────────────────────────────────────
function printHelp() {
  process.stdout.write(`tldr installer — detects your agents and installs TLDR for each one.

USAGE
  npx --allow-git=root -y github:0p9b/TLDR -- [subcommand] [flags]
  node bin/install.js [subcommand] [flags]     # from a clone
  bash install-full.sh [subcommand] [flags]    # the same installer
  pwsh install.ps1 [subcommand] [flags]        # the same installer

SUBCOMMANDS
  install               Install / refresh (default; bare flags = install).
  update                Fetch latest from GitHub and re-run install.
                        More: update --help
  uninstall             Remove TLDR from this machine (same as --uninstall).
  list                  Print provider matrix (same as --list).
  status                Show where TLDR is installed and whether it is current.
                        Changes nothing.
  config default <level>
                        Set the default level (off, lite, full, ultra) for new
                        chats in your user config.
  doctor                Run the installed hooks and check the installed files.
                        Changes nothing. Exits 1 when a check fails.

FLAGS
  --dry-run             Print what would run, do nothing.
  --force               Update targets that are already installed, and overwrite
                        TLDR files you have edited.
  --only <agent,...>    Install or uninstall only the named agents. Repeatable.
                        See --list for valid ids.
  --skip-skills         Don't run the npx-skills auto-detect fallback.
  --all                 Same as the default: every detected agent, with hooks.
  --minimal             Same as --no-hooks.
  --with-hooks          Wire session hooks for agents that have them. For Claude
                        Code only when the plugin, which has its own, is not
                        there. (Default ON.)
  --with-statusline     Also wire the TLDR statusline badge. (Default OFF.)
  --no-hooks            Install without session hooks.
  --hooks-only          Claude Code only: install or uninstall the hooks and
                        leave the plugin as it is.
  --uninstall, -u       Remove TLDR from this machine.
  --config-dir <path>   Claude Code config dir (hooks, settings.json, plugin).
                        Default: \$CLAUDE_CONFIG_DIR or ~/.claude. Other agents
                        use their own (XDG_CONFIG_HOME, OPENCLAW_WORKSPACE, …).
  --non-interactive     Never prompt; use defaults. (Auto when stdin is not a TTY.)
  --list                Print provider matrix and exit.
  --no-color            Disable ANSI colors.
  -h, --help            Show this help.

EXAMPLES
  npx --allow-git=root -y github:0p9b/TLDR                        # default install
  npx --allow-git=root -y github:0p9b/TLDR -- --only claude,codex
  npx --allow-git=root -y github:0p9b/TLDR -- status
  npx --allow-git=root -y github:0p9b/TLDR -- update
  npx --allow-git=root -y github:0p9b/TLDR -- uninstall
  node bin/install.js update --ref v0.25.0

  Issues: https://github.com/${REPO}/issues
`);
}

// ── Main ───────────────────────────────────────────────────────────────────
async function main() {
  const peeled = peelCommand(process.argv.slice(2));

  // update is its own flow (git fetch + reinstall) — never enter install parseArgs.
  if (peeled.command === 'update') {
    let updateOpts;
    try {
      updateOpts = UPDATE.parseUpdateArgs(peeled.argv);
    } catch (e) {
      process.stderr.write((e && e.message ? e.message : String(e)) + '\n');
      return 1;
    }
    const result = UPDATE.runUpdate(updateOpts, {
      repoRoot: detectRepoRoot(),
      candidates: [detectRepoRoot(), process.cwd()],
    });
    return result.exitCode || 0;
  }

  // config has no agents or config dir: handle it before the install parser.
  if (peeled.command === 'config') return configCommand(peeled.argv);
  if (peeled.command === 'doctor') return doctorCommand(peeled.argv);

  // Subcommand aliases → legacy flags (bare --list / --uninstall still work).
  let argv = peeled.argv;
  if (peeled.command === 'uninstall') argv = ['--uninstall', ...argv];
  if (peeled.command === 'list') argv = ['--list', ...argv];

  const opts = parseArgs(argv);
  if (opts.help) { printHelp(); return 0; }
  if (opts.listOnly) { printList(opts.noColor); return 0; }

  checkWslWindowsNode();
  checkNodeVersion();

  const configDir = path.resolve(opts.configDir || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'));
  const ctx = createContext(opts, { configDir });

  // These never put configDir into a shell command, so they run before the
  // check below.
  if (peeled.command === 'status') { statusAll(ctx); return 0; }
  if (opts.uninstall) return uninstallAll(ctx) ? 0 : 1;

  // The resolved config-dir path is interpolated into settings.json hook
  // command strings that Claude Code later runs through a shell, always inside
  // double quotes (e.g. `"${node}" "${activate}"`). Reject only the characters
  // that stay active INSIDE double quotes and enable injection: `"` (breaks out
  // of the quoting), and `` ` `` / `$` (command/variable substitution on POSIX),
  // plus newlines. Do NOT reject ( ) & < > ; | (literal when double-quoted, so
  // they block legit paths like `C:\Program Files (x86)\...\.claude`) and do NOT
  // reject `\` (the Windows path separator — every Windows config dir has it).
  if (/["`$\n\r]/.test(configDir)) {
    ctx.warn(`config-dir contains shell-unsafe characters and was refused: ${configDir}`);
    return 2;
  }

  ctx.say('🦉 TLDR installer');
  ctx.note(`  ${REPO}`);
  if (opts.dryRun) ctx.note('  (dry run — nothing will be written)');
  process.stdout.write('\n');

  if (opts.recorded) {
    await reinstallAll(ctx);
  } else {
    if (opts.only.length === 0 && !opts.nonInteractive) {
      const picks = await promptForOnly(PROVIDERS.filter(isDetected));
      if (picks) opts.only = picks;
    }
    await installAll(ctx);
  }

  // Auto-detect fallback if nothing matched
  if (!opts.recorded && !opts.skipSkills && opts.only.length === 0 && ctx.results.detected === 0) {
    ctx.say('→ no known agents detected — running npx-skills auto-detect fallback');
    // --yes --all (issue #370): skip the interactive skill picker so curl|bash actually installs.
    const r = ctx.io.run('npx', ['-y', 'skills', 'add', REPO, '--yes', '--all']);
    if ((r.status || 0) === 0) ctx.results.installed.push('skills-auto');
    else ctx.results.failed.push(['skills-auto', 'npx skills add (auto) failed']);
    process.stdout.write('\n');
  }

  // Summary
  process.stdout.write('\n');
  ctx.say('🦉 done');
  if (ctx.results.installed.length) {
    ctx.ok('  installed:');
    for (const a of ctx.results.installed) process.stdout.write(`    • ${a}\n`);
  }
  if (ctx.results.skipped.length) {
    process.stdout.write('  skipped:\n');
    for (const [id, why] of ctx.results.skipped) process.stdout.write(`    • ${id} — ${why}\n`);
  }
  if (ctx.results.failed.length) {
    ctx.warn('  failed:');
    for (const [id, why] of ctx.results.failed) process.stderr.write(`    • ${id} — ${why}\n`);
  }
  if (!ctx.results.installed.length && !ctx.results.skipped.length && !ctx.results.failed.length) {
    process.stdout.write(`  nothing detected. run with --list to see all ${PROVIDERS.length} supported agents,\n`);
    process.stdout.write('  or pass --only <agent> to force a specific target.\n');
  }
  process.stdout.write('\n');
  ctx.note("  start a new chat. /tldr lite|full|ultra|off changes the level ($tldr in Codex)");
  ctx.note(`  uninstall: npx --allow-git=root -y github:${REPO} -- --uninstall`);

  // Exit code: nonzero only if every detected agent failed
  if (ctx.results.detected > 0 && !ctx.results.installed.length && !ctx.results.skipped.length) return 1;
  return 0;
}

// A closed pipe (`tldr --list | head`) must not stop an install half way.
for (const out of [process.stdout, process.stderr]) {
  out.on('error', (err) => { if (err.code !== 'EPIPE') throw err; });
}

main().then(code => process.exit(code || 0))
      .catch(err => { process.stderr.write((err && err.stack || String(err)) + '\n'); process.exit(1); });
