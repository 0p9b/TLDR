// Runs one agent's adapter in-process, with its own io, probes and record.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createContext } = require('../../bin/lib/context.js');
const { realIO, dryIO } = require('../../bin/lib/io.js');
const { openRecord } = require('../../bin/lib/record.js');
const { adapterFor } = require('../../bin/lib/dispatch.js');
const { PROVIDERS } = require('../../bin/lib/providers.js');

export const provider = (id) => PROVIDERS.find(p => p.id === id);
export const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-ad-'));

// `run` answers commands the adapter executes, `capture` the ones it reads.
export function adapter(prov, { dry = false, run = () => ({ status: 0 }), capture = () => ({ status: 0, stdout: '' }), opts = {}, ...over } = {}) {
  const p = typeof prov === 'string' ? provider(prov) : prov;
  const calls = [], log = [];
  const say = (s) => log.push(s);
  const runner = (cmd, args) => { calls.push([cmd, ...args].join(' ')); return run(cmd, args); };
  const io = dry ? dryIO({ note: say, run: runner }) : realIO({ run: runner, warn: say, out: say });
  const ctx = createContext({ only: [], force: false, withHooks: false, ...opts, dryRun: dry }, {
    io, say, note: say, ok: say, warn: say,
    capture: (cmd, args) => capture(cmd, args), hasCmd: () => true,
    record: openRecord(null), ...over,
  });
  const a = adapterFor(p);
  const dir = over.dir || a.dirs(p, ctx)[0];
  ctx.entry = ctx.record.entry(p.id, dir);
  return {
    ctx, io, calls, log, dir, results: ctx.results,
    install: () => a.install(ctx, p, dir),
    uninstall: () => a.uninstall(ctx, p, dir),
    status: () => Object.fromEntries(a.status(ctx, p, dir)),
  };
}
