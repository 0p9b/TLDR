'use strict';
// Process helpers for the installer: spawning a CLI the same way on every
// platform, probing PATH, and capturing a command's output.

const child_process = require('child_process');

// On Windows, npm/npx/claude/gemini/codex etc. ship as `.cmd` batch shims.
// Node's spawnSync('claude', ...) returns ENOENT for these unless we either
// (a) set shell:true (cmd.exe respects PATHEXT) or
// (b) resolve the actual `.cmd` path before spawning.
// We pick (a) — simpler, fewer cross-version corner cases (and modern Node
// refuses to spawn .cmd/.bat shims with shell:false, CVE-2024-27980). Because
// cmd.exe parses & | < > ^ ( ) BEFORE the CRT argv split, we quote EVERY arg,
// not just ones with spaces: those metacharacters are literal inside double
// quotes, so quoting neutralizes command injection from an attacker-influenced
// path (e.g. process.cwd() = C:\dev\a&calc\TLDR). (%VAR% still expands inside
// quotes, but that substitutes a value — it does not execute a command.)
const IS_WIN = process.platform === 'win32';

function quoteWinArg(a) {
  if (!IS_WIN) return a;
  // Standard CommandLineToArgvW escaping, applied unconditionally.
  return '"' + String(a).replace(/\\(?=\\*"|$)/g, '\\\\').replace(/"/g, '\\"') + '"';
}

function spawnXplat(cmd, args, opts) {
  if (IS_WIN) {
    const quoted = args.map(quoteWinArg).join(' ');
    return child_process.spawnSync(`${cmd} ${quoted}`, [], Object.assign({ shell: true }, opts || {}));
  }
  return child_process.spawnSync(cmd, args, opts || {});
}

function runSpawn(cmd, args, opts, dry) {
  if (dry) { process.stdout.write(`  would run: ${cmd} ${args.join(' ')}\n`); return { status: 0 }; }
  process.stdout.write(`  $ ${cmd} ${args.join(' ')}\n`);
  return spawnXplat(cmd, args, Object.assign({ stdio: 'inherit' }, opts || {}));
}

function captureSpawn(cmd, args, opts) {
  try { return spawnXplat(cmd, args, Object.assign({ encoding: 'utf8' }, opts)); }
  catch (_) { return { status: 1, stdout: '', stderr: '' }; }
}

function shellEscape(s) { return `'${String(s).replace(/'/g, `'\\''`)}'`; }

function hasCmd(cmd) {
  try {
    if (process.platform === 'win32') {
      const r = child_process.spawnSync('where', [cmd], { stdio: 'ignore' });
      return r.status === 0;
    }
    const r = child_process.spawnSync('sh', ['-c', `command -v ${shellEscape(cmd)}`], { stdio: 'ignore' });
    return r.status === 0;
  } catch (_) { return false; }
}

module.exports = { IS_WIN, quoteWinArg, spawnXplat, runSpawn, captureSpawn, hasCmd };
