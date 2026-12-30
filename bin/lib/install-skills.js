'use strict';
// Agents without a native install here: `npx skills` puts the skill in place.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { REPO } = require('./manifest');

// Where `npx skills add -g -a <profile>` writes the skill (skills CLI 1.12).
// Replit has no global skills folder, so its install is project-only.
const SKILL_DIRS = {
  windsurf: ['.agents', 'skills'],
  openhands: ['.agents', 'skills'],
  'aider-desk': ['.aider-desk', 'skills'],
};
const skillFile = (prov) => {
  const rel = SKILL_DIRS[prov.id];
  return rel ? path.join(os.homedir(), ...rel, 'tldr', 'SKILL.md') : null;
};

const skills = {
  dirs: () => [os.homedir()],

  // --yes: without it a `curl | bash` run (no terminal) shows a picker nobody
  // can use and exits 0 having installed nothing (issue #370).
  // `-s '*' -a <profile> -g`: every TLDR skill, this agent only, for the whole
  // user account. `--all` would override -a and install to every known agent.
  install(ctx, prov) {
    const r = ctx.io.run('npx', ['-y', 'skills', 'add', REPO, '-a', prov.profile, '-s', '*', '-g', '--yes']);
    if (r.status === 0) ctx.done(prov.id);
    else ctx.fail(prov.id, `npx skills add (${prov.profile}) failed`);
  },

  // Nothing on disk says which agent such an install was for, so only act on
  // one we recorded or the user named.
  uninstall(ctx, prov) {
    if (!ctx.recorded && !ctx.opts.only.includes(prov.id)) return;
    const r = ctx.io.run('npx', ['-y', 'skills', 'remove', 'tldr', '-g', '-a', prov.profile, '-y']);
    if (r.status !== 0) throw new Error(`npx skills remove (${prov.profile}) failed`);
    if (!ctx.io.dryRun) ctx.ok(`  removed the TLDR skill from ${prov.label}`);
  },

  status: (ctx, prov) => {
    if (!ctx.recorded) return [['skill', 'absent']];
    const file = skillFile(prov);
    if (!file) return [['skill', 'installed']];
    return [['skill', skillPresent(file) ? 'installed' : 'missing']];
  },
};

function skillPresent(file) {
  try { return fs.statSync(file).isFile(); } catch (_) { return false; }
}

module.exports = { skills, skillFile, skillPresent };
