'use strict';
// What every adapter is handed: output, the io seam, process probes, the
// install record and the tally for the summary.

const fs = require('fs');
const path = require('path');
const { dryIO, realIO } = require('./io');
const { captureSpawn, hasCmd, runSpawn } = require('./process');
const { downloadBuffer } = require('./download');
const { openRecord } = require('./record');

const ROOT = path.resolve(__dirname, '..', '..');

// The checkout this installer runs from, or null when it was copied out alone.
function detectRepoRoot() {
  const has = (...p) => fs.existsSync(path.join(ROOT, ...p));
  return has('src', 'hooks') && has('skills') ? ROOT : null;
}

function packageVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; }
  catch (_) { return 'unknown'; }
}

function makeChalk(noColor) {
  const useColor = !noColor && process.stdout.isTTY && !process.env.NO_COLOR;
  const wrap = (codes) => (s) => useColor ? `\x1b[${codes}m${s}\x1b[0m` : s;
  return {
    orange: wrap('38;5;172'), dim: wrap('2'), red: wrap('31'),
    green: wrap('32'), yellow: wrap('33'),
  };
}

// Anything passed in `over` replaces the default, so a test can run an adapter
// in-process with its own io, probes and record.
function createContext(opts, over = {}) {
  const c = makeChalk(opts.noColor);
  const line = (stream, paint) => (s) => { stream.write(paint(s) + '\n'); };
  const results = { detected: 0, installed: [], skipped: [], failed: [] };
  const ctx = {
    opts, results,
    repoRoot: detectRepoRoot(),
    version: packageVersion(),
    say: line(process.stdout, c.orange),
    note: line(process.stdout, c.dim),
    ok: line(process.stdout, c.green),
    warn: line(process.stderr, c.red),
    capture: captureSpawn,
    hasCmd,
    record: null,
    done: (id) => { results.installed.push(id); },
    skip: (id, why) => { results.skipped.push([id, why]); },
    fail: (id, why) => { results.failed.push([id, why]); },
    ...over,
  };
  if (!ctx.io) {
    ctx.io = opts.dryRun
      ? dryIO({ note: ctx.note, run: (cmd, args, o) => runSpawn(cmd, args, o, true) })
      : realIO({ run: (cmd, args, o) => runSpawn(cmd, args, o, false), warn: ctx.warn, download: downloadBuffer });
  }
  if (!ctx.record) ctx.record = openRecord();
  return ctx;
}

module.exports = { createContext, detectRepoRoot, packageVersion, makeChalk };
