'use strict';
// Filesystem / process seam for the installer. Install code performs every
// mutation through an `io` object and never branches on --dry-run itself:
//   realIO  performs the operation
//   dryIO   records "would …" and performs nothing
// Reads (existsSync, readFileSync) stay on `fs` — a dry run should plan against
// the real on-disk state.

const fs = require('fs');
const { atomicWrite, createSecureTempDir } = require('./safe-fs');

// `run(cmd, args)`, `out(line)` and `download(url)` are injected so this module
// owns no process or network state. run → { status }; download → Promise<Buffer>.
// `download` is a thunk because the real fetcher lives in download.js.
//
// `unlink` and `rm` return true when the path is gone afterwards. Any other
// outcome is warned about and collected in `failures`, so a caller never claims
// it removed something it could not.
function realIO({ run, out = (s) => process.stdout.write(s + '\n'), warn = () => {}, download }) {
  const failures = [];
  const remove = (p, fn) => {
    try { fn(p); return true; } catch (e) {
      if (e && e.code === 'ENOENT') return true;
      failures.push(p);
      warn(`  could not remove ${p}: ${(e && e.message) || e}`);
      return false;
    }
  };
  return {
    dryRun: false,
    failures,
    mkdirp: (p) => { fs.mkdirSync(p, { recursive: true }); },
    copyFile: (src, dest) => { fs.copyFileSync(src, dest); },
    copyDir: (src, dest) => { fs.cpSync(src, dest, { recursive: true }); },
    // COPYFILE_EXCL refuses any pre-existing destination, including a planted
    // symlink, so a backup never follows or clobbers a link target.
    copyFileExcl: (src, dest) => {
      try { fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL); }
      catch (e) { if (!e || e.code !== 'EEXIST') throw e; /* keep the first backup */ }
    },
    writeFile: (p, text) => { fs.writeFileSync(p, text); },
    atomicWrite: (p, text, mode) => { atomicWrite(p, text, mode); },
    unlink: (p) => remove(p, fs.unlinkSync),
    rm: (p) => remove(p, (x) => fs.rmSync(x, { recursive: true, force: true })),
    // A folder that still holds something is left in place.
    rmdirIfEmpty: (p) => { try { fs.rmdirSync(p); } catch (_) { /* not empty or absent */ } },
    run,
    // fetch resolves to the body; tempDir creates a private 0700 dir.
    fetch: (url) => download(url),
    tempDir: (prefix) => createSecureTempDir(prefix),
    report: (msg) => out(msg),
  };
}

function dryIO({ note, run }) {
  const plan = [];
  const would = (op, target) => { plan.push({ op, target }); note(`  would ${op} ${target}`); return true; };
  return {
    dryRun: true,
    failures: [],
    plan,
    mkdirp: (p) => would('mkdir', p),
    copyFile: (_src, dest) => would('write', dest),
    copyDir: (_src, dest) => would('copy', dest + '/'),
    copyFileExcl: (_src, dest) => would('write', dest),
    writeFile: (p) => would('write', p),
    atomicWrite: (p) => would('write', p),
    unlink: (p) => would('remove', p),
    rm: (p) => would('remove', p),
    rmdirIfEmpty: () => {},
    // A dry run never touches the network or creates dirs: fetch resolves to
    // null (no body, so no integrity check) and tempDir returns a placeholder.
    fetch: async (url) => { would('download', url); return null; },
    tempDir: (prefix) => require('path').join(require('os').tmpdir(), prefix + 'DRYRUN'),
    run,                    // runSpawn(..., dry=true) prints "would run: …" and returns {status:0}
    report: () => {},       // "installed: …" lines are not true in a dry run
  };
}

module.exports = { realIO, dryIO };
