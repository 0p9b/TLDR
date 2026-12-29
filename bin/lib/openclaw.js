// TLDR → OpenClaw install / uninstall helper.
//
// OpenClaw is a self-hosted gateway that orchestrates Claude Code, Codex,
// Pi, OpenCode, and others. It has its own workspace + skills system at
// ~/.openclaw/workspace/. Skills there appear in a compact list and are
// loaded on-demand by the model — they are NOT injected as system prompt
// each turn. The bootstrap files (AGENTS.md, SOUL.md, TOOLS.md, MEMORY.md)
// ARE injected each turn under "Project Context", subject to a 12K-per-file
// and 60K-total cap.
//
// To make TLDR always-on through OpenClaw, we do two writes:
//   1. Drop a copy of skills/tldr/SKILL.md into <workspace>/skills/tldr/
//      with OpenClaw-required frontmatter (`version`, `always: true`) merged
//      in. Makes the skill discoverable via `openclaw skills list` and lets
//      the orchestrated agent `read` it on demand.
//   2. Append a tiny marker-fenced bootstrap snippet to <workspace>/SOUL.md
//      pointing the agent at the skill. SOUL.md is auto-injected each turn,
//      so this is what actually drives always-on behavior.
//
// Idempotent on both writes. Uninstall removes the skill folder and strips
// the marker block from SOUL.md while preserving any user-authored content.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { upsertFencedBlock } = require('./fenced');
const { ownedState, putOwned, removeDir } = require('./owned-files');
const { fencedRulesetState, stripFencedFile, bootstrapBody, effectiveLevel } = require('./rules-file');
const {
  OPENCLAW_SKILL_NAME: SKILL_NAME,
  OPENCLAW_SOUL_MARK_BEGIN: MARK_BEGIN,
  OPENCLAW_SOUL_MARK_END: MARK_END,
} = require('./manifest');

const SKILL_VERSION = '1.0.0';
const SOUL_FILE = 'SOUL.md';

function resolveWorkspace(env = process.env) {
  if (env.OPENCLAW_WORKSPACE) return path.resolve(env.OPENCLAW_WORKSPACE);
  return path.join(os.homedir(), '.openclaw', 'workspace');
}

function readIfExists(p) {
  try { return fs.readFileSync(p, 'utf8'); } catch (_) { return null; }
}

// ── Frontmatter helpers ───────────────────────────────────────────────────
// Lightweight YAML merge — we only need to insert `version` and `always` if
// they're absent. Avoids pulling in a YAML dep for a job this small. The
// TLDR SKILL.md uses block-scalar `description: >`, which a naive split
// would mangle — but since we're only ever appending top-level keys (never
// editing existing ones), a string-prepend after the leading `---\n` is safe.

function splitFrontmatter(src) {
  if (!src.startsWith('---\n') && !src.startsWith('---\r\n')) {
    return { frontmatter: '', body: src };
  }
  const after = src.slice(src.indexOf('\n') + 1);
  const endRe = /(^|\n)---\s*(\r?\n|$)/;
  const m = endRe.exec(after);
  if (!m) return { frontmatter: '', body: src };
  const fmEnd = m.index + (m[1] ? 1 : 0);
  const fm = after.slice(0, fmEnd);
  const rest = after.slice(m.index + m[0].length);
  return { frontmatter: fm, body: rest };
}

function frontmatterHasKey(fm, key) {
  const re = new RegExp('(^|\\n)' + key + '\\s*:', 'i');
  return re.test(fm);
}

function mergeOpenclawFrontmatter(src) {
  const { frontmatter, body } = splitFrontmatter(src);
  const additions = [];
  if (!frontmatterHasKey(frontmatter, 'name')) additions.push(`name: ${SKILL_NAME}`);
  if (!frontmatterHasKey(frontmatter, 'version')) additions.push(`version: ${SKILL_VERSION}`);
  if (!frontmatterHasKey(frontmatter, 'always')) additions.push('always: true');
  if (additions.length === 0 && frontmatter) return src;
  const fmBody = (frontmatter ? frontmatter.trimEnd() + '\n' : '') + additions.join('\n') + (additions.length ? '\n' : '');
  return '---\n' + fmBody + '---\n' + body;
}

// ── Shipped text ──────────────────────────────────────────────────────────
function loadSkillBody(repoRoot) {
  if (!repoRoot) return null;
  return readIfExists(path.join(repoRoot, 'skills', SKILL_NAME, 'SKILL.md'));
}

// ── Adapter ───────────────────────────────────────────────────────────────
// Loaded on use: a detached installer has no src/ folder, and never gets here.
const snippet = (level = effectiveLevel()) => bootstrapBody(repoRootOf(), level);
// ctx.repoRoot is the clone the installer runs from; a detached copy never gets here.
let REPO_ROOT = null;
const repoRootOf = () => REPO_ROOT || path.resolve(__dirname, '..', '..');

const skillFiles = (ctx, dir) =>
  [[path.join(dir, 'skills', SKILL_NAME, 'SKILL.md'), mergeOpenclawFrontmatter(loadSkillBody(ctx.repoRoot))]];

const openclaw = {
  needsClone: true,
  dirs: () => [resolveWorkspace()],

  install(ctx, prov, dir) {
    const { io, note, opts, warn } = ctx;
    if (!fs.existsSync(dir)) {
      if (!opts.force) {
        warn(`  openclaw workspace not found at ${dir}.`);
        note('  Either install OpenClaw (https://openclaw.ai) and re-run, or pass --force to mkdir.');
        throw new Error('workspace missing');
      }
      io.mkdirp(dir);
    }
    putOwned(ctx, skillFiles(ctx, dir));

    const soul = path.join(dir, SOUL_FILE);
    REPO_ROOT = ctx.repoRoot || REPO_ROOT;
    const level = effectiveLevel();
    if (level === 'off') {
      stripFencedFile(soul, MARK_BEGIN, MARK_END, ctx);
    } else {
      const existing = readIfExists(soul);
      const next = upsertFencedBlock(existing, MARK_BEGIN, MARK_END, snippet(level));
      if (next === existing) {
        note(`  ${soul} already contains TLDR bootstrap`);
      } else {
        // Temp file + rename: a planted symlink is replaced, never written through.
        io.atomicWrite(soul, next, 0o644);
        io.report(`  wrote bootstrap block to ${soul}`);
      }
    }
    ctx.done(prov.id);
  },

  applyLevel(ctx, prov, dir, level) {
    REPO_ROOT = ctx.repoRoot || REPO_ROOT;
    const soul = path.join(dir, SOUL_FILE);
    if (level === 'off') return stripFencedFile(soul, MARK_BEGIN, MARK_END, ctx);
    const existing = readIfExists(soul);
    const next = upsertFencedBlock(existing, MARK_BEGIN, MARK_END, snippet(level));
    if (next === existing) return false;
    ctx.io.atomicWrite(soul, next, 0o644);
    ctx.io.report(`  wrote bootstrap block to ${soul}`);
    return true;
  },

  uninstall(ctx, prov, dir) {
    const skill = removeDir(ctx, path.join(dir, 'skills', SKILL_NAME));
    const block = stripFencedFile(path.join(dir, SOUL_FILE), MARK_BEGIN, MARK_END, ctx);
    if ((skill || block) && !ctx.io.dryRun) ctx.ok('  pruned TLDR entries from OpenClaw workspace');
  },

  status: (ctx, prov, dir) => {
    REPO_ROOT = ctx.repoRoot || REPO_ROOT;
    const level = effectiveLevel();
    return [
      ['rules', fencedRulesetState(path.join(dir, SOUL_FILE), MARK_BEGIN, MARK_END,
        level === 'off' ? null : snippet(level), level)],
      ['skill', ownedState(ctx.entry, skillFiles(ctx, dir))],
    ];
  },
};

module.exports = {
  openclaw,
  resolveWorkspace,
  // exported for tests
  mergeOpenclawFrontmatter,
  splitFrontmatter,
  MARK_BEGIN,
  MARK_END,
  SKILL_NAME,
  SKILL_VERSION,
};
