'use strict';
// The TLDR hook scripts, as [destination, content] pairs, and how they get to
// disk. They are ours and live in folders of ours, so a re-install always
// replaces them.

const fs = require('fs');
const path = require('path');
const { loadRemoteChecksums, sha256Hex } = require('./download');
const { PINNED_REF, REPO, RETIRED_HOOK_FILES } = require('./manifest');

const REMOTE = `https://raw.githubusercontent.com/${REPO}/${PINNED_REF}/src/hooks`;

const fromClone = (repoRoot, names, dir) =>
  names.map(f => [path.join(dir, f), fs.readFileSync(path.join(repoRoot, 'src', 'hooks', f))]);

// For an installer running without a clone. Every file is checked against the
// manifest published with the same release, and all of them are in memory
// before the caller writes one. A dry run fetches nothing and gets null bodies.
async function fromRelease(io, names, dir) {
  const files = [];
  let checksums;
  for (const f of names) {
    let body;
    try { body = await io.fetch(`${REMOTE}/${f}`); }
    catch (e) { throw new Error(`download ${f} failed: ${e.message}`); }
    if (body) {
      if (checksums === undefined) checksums = await loadRemoteChecksums(REMOTE);
      if (!checksums) throw new Error(`integrity manifest unavailable — refusing to install unverified ${f}`);
      const want = checksums.get(f), got = sha256Hex(body);
      if (want !== got) {
        throw new Error(`integrity check failed for ${f} (expected ${want || '<not in manifest>'}, got ${got}) — ` +
                        'refusing to install a hook that does not match the published manifest');
      }
    }
    files.push([path.join(dir, f), body]);
  }
  return files;
}

function writeScripts(io, files) {
  for (const [dest, body] of files) {
    io.mkdirp(path.dirname(dest));
    // Temp file + rename: a planted symlink is replaced, never followed.
    io.atomicWrite(dest, body, 0o644);
  }
  for (const dir of new Set(files.map(([dest]) => path.dirname(dest)))) {
    for (const name of RETIRED_HOOK_FILES) {
      const old = path.join(dir, name);
      if (fs.existsSync(old)) io.unlink(old);
    }
  }
}

module.exports = { fromClone, fromRelease, writeScripts };
