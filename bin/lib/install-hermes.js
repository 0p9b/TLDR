'use strict';
// Hermes Agent native install: merge the TLDR ruleset into SOUL.md and copy the
// skill suite. Writes through the injected `ctx.io` (see io.js).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { findFencedBlocks, upsertFencedBlock } = require('./fenced');
const { filesUnder, ownedState, putOwned, removeDir, removeRetired } = require('./owned-files');
const { fencedRulesetState, stripFencedFile, promptBody, effectiveLevel } = require('./rules-file');
const { RETIRED_SKILL_DIRS, SKILL_DIRS } = require('./manifest');

// Hermes reads its live instructions from <HERMES_HOME>/SOUL.md (default
// ~/.hermes/SOUL.md). We MERGE the TLDR ruleset (TLDR.md) into SOUL.md between
// managed markers — the SAME markers the prompt-only `install.sh --with-hermes`
// path uses — so both installers converge on one file, stay idempotent against
// each other, and never double-insert. Uninstall strips exactly the marked
// block, preserving any user-authored content above and below.
//
// Interop note: install.sh honors only $HOME/.hermes; we additionally respect
// HERMES_HOME (matches the full-installer convention and makes the path
// testable). When HERMES_HOME is unset both resolve to ~/.hermes, so real-world
// default installs remain byte-interoperable via the shared markers.
const HERMES_MARK_BEGIN = '<!-- TLDR.MD START -->';
const HERMES_MARK_END = '<!-- TLDR.MD END -->';

function hermesConfigDir() {
  return process.env.HERMES_HOME || path.join(os.homedir(), '.hermes');
}

// The managed block body is the prompt form at the effective default level:
// the same bytes as TLDR.md (repo root) at `ultra`, which install.sh resolves
// as PROMPT_PATH.
const loadHermesRuleset = (repoRoot, level = effectiveLevel()) => promptBody(repoRoot, level);

// Compute the next SOUL.md contents for an install. The shared fence engine
// decides what is ours, so an unpaired marker never costs the user their text.
// Idempotency uses the same `promptBody in text` short-circuit as install.sh,
// so a ruleset that script wrote without markers is recognized too.
function mergeHermesSoul(existing, promptText) {
  const promptBody = promptText.replace(/\n+$/, '');           // python rstrip("\n")
  if (existing !== null && existing.includes(promptBody)) return { action: 'unchanged', text: null };
  const action = existing === null || existing.trim() === '' ? 'installed'
    : findFencedBlocks(existing, HERMES_MARK_BEGIN, HERMES_MARK_END).length ? 'updated' : 'merged';
  return { action, text: upsertFencedBlock(existing, HERMES_MARK_BEGIN, HERMES_MARK_END, promptBody) };
}

const skillFiles = (ctx, dir) => SKILL_DIRS.flatMap(name =>
  filesUnder(path.join(ctx.repoRoot, 'skills', name), path.join(dir, 'skills', 'productivity', name)));

const retiredSkills = (dir) => RETIRED_SKILL_DIRS.map(name => path.join(dir, 'skills', 'productivity', name));

const hermes = {
  needsClone: true,
  dirs: () => [hermesConfigDir()],

  install(ctx, prov, dir) {
    const { note, io } = ctx;
    const soul = path.join(dir, 'SOUL.md');
    const level = effectiveLevel();
    if (level === 'off') {
      stripFencedFile(soul, HERMES_MARK_BEGIN, HERMES_MARK_END, ctx);
    } else {
      const existing = fs.existsSync(soul) ? fs.readFileSync(soul, 'utf8') : null;
      const r = mergeHermesSoul(existing, loadHermesRuleset(ctx.repoRoot, level));
      if (r.action === 'unchanged') {
        note(`  ${soul} already contains the current TLDR ruleset`);
      } else {
        // Temp file + rename: a planted symlink is replaced, never written through.
        io.atomicWrite(soul, r.text, 0o644);
        io.report(`  ${r.action}: ${soul}`);
      }
    }
    putOwned(ctx, skillFiles(ctx, dir));
    removeRetired(ctx, retiredSkills(dir));
    ctx.done(prov.id);
  },

  applyLevel(ctx, prov, dir, level) {
    const soul = path.join(dir, 'SOUL.md');
    if (level === 'off') return stripFencedFile(soul, HERMES_MARK_BEGIN, HERMES_MARK_END, ctx);
    const existing = fs.existsSync(soul) ? fs.readFileSync(soul, 'utf8') : null;
    const r = mergeHermesSoul(existing, loadHermesRuleset(ctx.repoRoot, level));
    if (r.action === 'unchanged') return false;
    ctx.io.atomicWrite(soul, r.text, 0o644);
    ctx.io.report(`  ${r.action}: ${soul}`);
    return true;
  },

  uninstall(ctx, prov, dir) {
    const { io, ok } = ctx;
    stripFencedFile(path.join(dir, 'SOUL.md'), HERMES_MARK_BEGIN, HERMES_MARK_END, ctx);
    const removed = SKILL_DIRS.filter(name => removeDir(ctx, path.join(dir, 'skills', 'productivity', name)));
    removeRetired(ctx, retiredSkills(dir));
    if (removed.length && !io.dryRun) ok('  pruned TLDR skills from Hermes');
    // Where an older installer put them.
    if (removeDir(ctx, path.join(dir, 'skills', 'tldr')) && !io.dryRun) ok('  pruned legacy TLDR skill dir from Hermes');
  },

  status: (ctx, prov, dir) => {
    const level = effectiveLevel();
    return [
      ['rules', fencedRulesetState(path.join(dir, 'SOUL.md'), HERMES_MARK_BEGIN, HERMES_MARK_END,
        level === 'off' ? null : loadHermesRuleset(ctx.repoRoot, level), level)],
      ['skill', ownedState(ctx.entry, skillFiles(ctx, dir))],
    ];
  },
};

module.exports = { hermes, mergeHermesSoul, hermesConfigDir, HERMES_MARK_BEGIN, HERMES_MARK_END };
