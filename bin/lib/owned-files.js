'use strict';
// Files TLDR puts in an agent's folder that a user may then edit: skills,
// commands, the opencode plugin. A re-install refreshes what we wrote and keeps
// what the user changed.
//
// A file is ours to replace when its content is what we last wrote (per the
// install record) or any version TLDR shipped before the record existed. `files`
// is always a list of [destination, content] pairs.

const fs = require('fs');
const path = require('path');
const { sha256Hex } = require('./download');
const SHIPPED = new Set(require('./shipped-hashes.json'));

const read = (p) => { try { return fs.readFileSync(p); } catch (_) { return null; } };

// Every file under srcDir as a pair under destDir.
function filesUnder(srcDir, destDir) {
  return fs.readdirSync(srcDir, { withFileTypes: true }).flatMap(e => {
    const src = path.join(srcDir, e.name), dest = path.join(destDir, e.name);
    return e.isDirectory() ? filesUnder(src, dest) : [[dest, fs.readFileSync(src)]];
  });
}

const isOurs = (entry, dest, current) => {
  const hash = sha256Hex(current);
  return entry.files[dest] === hash || SHIPPED.has(hash);
};

function putOwned(ctx, files) {
  const { io, note, warn, opts, entry } = ctx;
  let wrote = 0;
  for (const [dest, content] of files) {
    const body = Buffer.from(content);
    const current = read(dest);
    if (current && current.equals(body)) {
      entry.files[dest] = sha256Hex(body);
      continue;
    }
    if (current && !opts.force && !isOurs(entry, dest, current)) {
      warn(`  kept ${dest} (you changed it; --force to overwrite)`);
      continue;
    }
    io.mkdirp(path.dirname(dest));
    // A planted symlink is replaced by the file, never written through.
    io.atomicWrite(dest, body, 0o644);
    io.report(`  installed: ${dest}`);
    entry.files[dest] = sha256Hex(body);
    wrote++;
  }
  if (!wrote) note('  files already current');
}

// Remove a folder of ours. True when it was there and is gone.
function removeDir({ io, note }, dir) {
  if (!fs.existsSync(dir) || !io.rm(dir)) return false;
  if (!io.dryRun) note(`  removed ${dir}`);
  return true;
}

const lstat = (p) => { try { return fs.lstatSync(p); } catch (_) { return null; } };

// Remove files and folders of features TLDR no longer has. Only a file that is
// byte for byte one we shipped goes; an edited one stays and is named. Symlinks
// belong to whoever made them (`npx skills` links its skills), so they are never
// followed. True when anything was removed.
function removeRetired(ctx, paths) {
  const { io, note, warn, entry } = ctx;
  let removed = 0;
  const visit = (p) => {
    const st = lstat(p);
    if (!st) return;
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(p)) visit(path.join(p, name));
      io.rmdirIfEmpty(p);
    } else if (st.isFile()) {
      const current = read(p);
      if (!current || !isOurs(entry, p, current)) {
        warn(`  kept ${p} (not a copy TLDR shipped; TLDR no longer uses it)`);
      } else if (io.unlink(p)) {
        removed++;
      }
    }
  };
  paths.forEach(visit);
  if (removed && !io.dryRun) note(`  removed ${removed} file(s) of features TLDR no longer has`);
  return removed > 0;
}

// Forget the recorded hashes of files that are gone.
function forgetMissing(entry) {
  for (const f of Object.keys(entry.files)) if (!fs.existsSync(f)) delete entry.files[f];
}

// 'installed' (all current) | 'edited' (current but for the user's changes) |
// 'stale' | 'absent' (none there).
function ownedState(entry, files) {
  let present = 0, edited = 0, old = 0;
  for (const [dest, content] of files) {
    const current = read(dest);
    if (!current) { old++; continue; }
    present++;
    if (current.equals(Buffer.from(content))) continue;
    if (isOurs(entry, dest, current)) old++; else edited++;
  }
  if (!present) return 'absent';
  return old ? 'stale' : edited ? 'edited' : 'installed';
}

module.exports = { filesUnder, putOwned, ownedState, removeDir, removeRetired, forgetMissing };
