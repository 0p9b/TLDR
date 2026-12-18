'use strict';
// ~/.tldr/install.json: what the installer put on this machine, so update,
// status and uninstall don't have to guess. Stays local and holds no secrets.
//
//   { schema: 1, version, installs: [{ id, dir, flags, files: { path: sha256 } }] }
//
// One entry per agent and folder, because an agent can be installed in more
// than one (DSH_HOME, CLAUDE_CONFIG_DIR …). A missing or damaged file reads as
// empty: callers then work from what is on disk, and the next install writes a
// new one.

const fs = require('fs');
const os = require('os');
const path = require('path');

const recordPath = () => path.join(os.homedir(), '.tldr', 'install.json');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function readInstalls(file) {
  if (!file) return { version: null, installs: [] };
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const installs = (Array.isArray(data.installs) ? data.installs : [])
      .filter(e => isObj(e) && typeof e.id === 'string' && typeof e.dir === 'string' && path.isAbsolute(e.dir))
      .map(e => ({ id: e.id, dir: e.dir, flags: isObj(e.flags) ? e.flags : {}, files: isObj(e.files) ? e.files : {} }));
    return { version: typeof data.version === 'string' ? data.version : null, installs };
  } catch (_) { return { version: null, installs: [] }; }
}

// `file: null` keeps the record in memory only (tests).
function openRecord(file = recordPath()) {
  const { version, installs } = readInstalls(file);
  const find = (id, dir) => installs.find(e => e.id === id && e.dir === dir);
  return {
    version,
    installs,
    find,
    dirs: (id) => installs.filter(e => e.id === id).map(e => e.dir),
    // The entry for this agent and folder, created on first use.
    entry(id, dir) {
      let e = find(id, dir);
      if (!e) { e = { id, dir, flags: {}, files: {} }; installs.push(e); }
      return e;
    },
    drop(id, dir) {
      const i = installs.findIndex(e => e.id === id && e.dir === dir);
      if (i !== -1) installs.splice(i, 1);
    },
    save(io, newVersion) {
      if (!file) return;
      if (installs.length) {
        io.mkdirp(path.dirname(file));
        io.atomicWrite(file, JSON.stringify({ schema: 1, version: newVersion, installs }, null, 2) + '\n', 0o600);
      } else if (fs.existsSync(file)) {
        io.unlink(file);
        io.rmdirIfEmpty(path.dirname(file));
      }
    },
  };
}

module.exports = { openRecord, recordPath };
