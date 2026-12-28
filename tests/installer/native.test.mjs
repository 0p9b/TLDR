// Native AGENTS.md-convention installs — codex / pi / grok / antigravity / omp / cursor.
//
// These agents auto-discover skills from a directory; most also auto-load a
// global AGENTS.md. TLDR installs natively (no npx, no network): the fenced
// ruleset in <dir>/<rules> (when the agent has a global rules file) plus the
// full TLDR skill suite copied into <dir>/<skills>/<name>/. Driven purely
// through a throwaway HOME; `--only <id>` makes the provider explicit.
//
// Verified surfaces (from on-machine recon):
//   codex       → ~/.codex/AGENTS.md              + ~/.codex/skills/
//   pi          → ~/.pi/agent/AGENTS.md           + ~/.pi/agent/skills/
//   feynman     → ~/.feynman/agent/AGENTS.md      + ~/.feynman/agent/skills/
//   pi-roam     → ~/.config/pi/AGENTS.md          + ~/.config/pi/skills/
//   grok        → ~/.grok/AGENTS.md               + ~/.grok/skills/
//   antigravity → ~/.gemini/config/AGENTS.md      + ~/.gemini/config/skills/
//   omp         → ~/.omp/agent/AGENTS.md          + ~/.omp/agent/skills/
//   cursor      → (no global rules file)          + ~/.cursor/skills/   [skill-only]

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const INSTALLER = path.join(REPO_ROOT, 'bin', 'install.js');

// Must match the fenced-block markers in bin/install.js.
const BEGIN = '<!-- tldr-begin -->';
const END = '<!-- tldr-end -->';
const FLEET_BEGIN = '<!-- tldr:begin fleet-default -->';
const FLEET_END = '<!-- tldr:end fleet-default -->';
const RULESET = fs.readFileSync(path.join(REPO_ROOT, 'src', 'rules', 'tldr-activate.md'), 'utf8').trim();
const FLEET_BLOCK = `${FLEET_BEGIN}\n${RULESET}\n${FLEET_END}\n`;

// Provider id → native dir (relative to HOME) and whether it has a global
// always-on rules file (cursor is skill-only). `mode: 'file'` is a standalone
// rule file TLDR owns; `rulesPath` is a rules file outside the agent dir;
// `skillsSub` is a skills folder outside the agent dir.
const NATIVE = [
  { id: 'codex', sub: ['.codex'], rules: true },
  { id: 'pi', sub: ['.pi', 'agent'], rules: true },
  { id: 'feynman', sub: ['.feynman', 'agent'], rules: true },
  { id: 'pi-roam', sub: ['.config', 'pi'], rules: true },
  { id: 'grok', sub: ['.grok'], rules: true },
  { id: 'antigravity', sub: ['.gemini', 'config'], rules: true },
  { id: 'omp', sub: ['.omp', 'agent'], rules: true },
  { id: 'prime', sub: ['.prime', 'agent'], rules: true },
  { id: 'dsh', sub: ['.dsh'], rules: true },
  { id: 'zcode', sub: ['.zcode'], rules: true },
  { id: 'cline', sub: ['.cline'], rules: true, file: 'CLINE.md' },
  { id: 'cursor', sub: ['.cursor'], rules: false },
  { id: 'amp', sub: ['.config', 'amp'], rules: true },
  { id: 'copilot', sub: ['.copilot'], rules: true, file: 'copilot-instructions.md' },
  { id: 'crush', sub: ['.config', 'crush'], rules: true, file: 'CRUSH.md' },
  { id: 'devin', sub: ['.config', 'devin'], rules: true },
  { id: 'droid', sub: ['.factory'], rules: true },
  { id: 'forgecode', sub: ['.forge'], rules: true },
  { id: 'goose', sub: ['.config', 'goose'], rules: true, skillsSub: ['.agents', 'skills'] },
  { id: 'iflow', sub: ['.iflow'], rules: true, file: 'IFLOW.md' },
  { id: 'junie', sub: ['.junie'], rules: true },
  { id: 'qoder', sub: ['.qoder'], rules: true },
  { id: 'qwen', sub: ['.qwen'], rules: true, file: 'QWEN.md' },
  { id: 'rovodev', sub: ['.rovodev'], rules: true },
  { id: 'tabnine', sub: ['.tabnine', 'agent'], rules: true, file: 'TABNINE.md' },
  { id: 'trae', sub: ['.trae'], rules: true, file: 'user_rules' },
  { id: 'warp', sub: ['.warp'], rules: true, rulesPath: ['.agents', 'AGENTS.md'], skillsSub: ['.agents', 'skills'] },
  { id: 'continue', sub: ['.continue'], rules: true, file: 'rules/tldr.md', mode: 'file' },
  { id: 'kilo', sub: ['.config', 'kilo'], rules: true, skillsSub: ['.kilo', 'skills'] },
  { id: 'roo', sub: ['.roo'], rules: true, file: 'rules/tldr.md', mode: 'file' },
  { id: 'augment', sub: ['.augment'], rules: true, file: 'rules/tldr.md', mode: 'file' },
  { id: 'bob', sub: ['.bob'], rules: true, file: 'rules/tldr.md', mode: 'file' },
  { id: 'kiro', sub: ['.kiro'], rules: true, file: 'steering/tldr.md', mode: 'file' },
];

function freshHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-native-'));
}

function runInstaller(args, home) {
  // Sandbox every config root the installer/uninstaller might touch.
  return spawnSync('node', [INSTALLER, ...args, '--non-interactive'], {
    env: {
      ...process.env,
      HOME: home,
      HERMES_HOME: path.join(home, '.hermes'),
      CLAUDE_CONFIG_DIR: path.join(home, '.claude'),
      XDG_CONFIG_HOME: path.join(home, '.config'),
      OPENCLAW_WORKSPACE: path.join(home, '.openclaw', 'workspace'),
      NO_COLOR: '1',
    },
    encoding: 'utf8',
  });
}

const dirFor = (home, prov) => path.join(home, ...prov.sub);
const rulesFor = (home, prov) => (prov.rulesPath
  ? path.join(home, ...prov.rulesPath)
  : path.join(dirFor(home, prov), prov.file || 'AGENTS.md'));
const skillFor = (home, prov) => path.join(home, ...(prov.skillsSub || [...prov.sub, 'skills']), 'tldr', 'SKILL.md');
const countMarkers = (text, needle) => text.split(needle).length - 1;

for (const prov of NATIVE) {
  test(`${prov.id}: fresh install writes ${prov.rules ? (prov.mode === 'file' ? 'rule file + ' : 'fenced AGENTS.md + ') : ''}skills/tldr/`, () => {
    const home = freshHome();
    try {
      const r = runInstaller(['--only', prov.id], home);
      assert.notEqual(r.status, 2, `argv error: ${r.stderr}`);

      const skill = skillFor(home, prov);
      assert.ok(fs.existsSync(skill), `${prov.id}: skills/tldr/SKILL.md not copied`);
      assert.match(fs.readFileSync(skill, 'utf8'), /name:\s*tldr/, `${prov.id}: SKILL.md frontmatter missing`);

      if (prov.rules && prov.mode === 'file') {
        const rules = rulesFor(home, prov);
        assert.ok(fs.existsSync(rules), `${prov.id}: rule file not created`);
        const text = fs.readFileSync(rules, 'utf8');
        assert.ok(!text.includes(BEGIN), `${prov.id}: standalone rule file must not carry fenced markers`);
        assert.match(text, /TLDR MODE ACTIVE — level: ultra/, `${prov.id}: ruleset body missing`);
      } else if (prov.rules) {
        const rules = rulesFor(home, prov);
        assert.ok(fs.existsSync(rules), `${prov.id}: AGENTS.md not created`);
        const text = fs.readFileSync(rules, 'utf8');
        assert.ok(text.includes(BEGIN) && text.includes(END), `${prov.id}: markers missing`);
        assert.ok(text.indexOf(BEGIN) < text.indexOf(END), `${prov.id}: markers out of order`);
        assert.match(text, /TLDR MODE ACTIVE — level: ultra/, `${prov.id}: ruleset body missing`);
      } else {
        assert.equal(fs.existsSync(rulesFor(home, prov)), false, `${prov.id}: skill-only agent must not create AGENTS.md`);
      }
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  test(`${prov.id}: re-install is idempotent`, () => {
    const home = freshHome();
    try {
      assert.notEqual(runInstaller(['--only', prov.id], home).status, 2);
      const probe = prov.rules ? rulesFor(home, prov) : skillFor(home, prov);
      const first = fs.readFileSync(probe, 'utf8');
      assert.notEqual(runInstaller(['--only', prov.id], home).status, 2);
      const second = fs.readFileSync(probe, 'utf8');
      assert.equal(second, first, `${prov.id}: re-install mutated ${path.basename(probe)}`);
      if (prov.rules && prov.mode !== 'file') assert.equal(countMarkers(second, BEGIN), 1, `${prov.id}: begin marker duplicated`);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  test(`${prov.id}: uninstall removes the skill${prov.rules ? (prov.mode === 'file' ? ' + the rule file, preserving user rules' : ' + strips the block, preserving user content') : ''}`, () => {
    const home = freshHome();
    try {
      const dir = dirFor(home, prov);
      fs.mkdirSync(dir, { recursive: true });
      if (prov.rules && prov.mode === 'file') {
        const sibling = path.join(path.dirname(rulesFor(home, prov)), 'mine.md');
        fs.mkdirSync(path.dirname(sibling), { recursive: true });
        fs.writeFileSync(sibling, 'keep me\n');
        fs.writeFileSync(rulesFor(home, prov), 'TLDR MODE ACTIVE — level: ultra\n');
      } else if (prov.rules) {
        fs.mkdirSync(path.dirname(rulesFor(home, prov)), { recursive: true });
        const above = '# My own global rules\n\nkeep this above.\n';
        const below = '## My footer\n\nkeep this below.\n';
        const block = `${BEGIN}\nTLDR MODE ACTIVE — level: full: verdict first.\n${END}\n`;
        fs.writeFileSync(rulesFor(home, prov), `${above}\n${block}\n${below}`);
      }
      fs.mkdirSync(path.dirname(skillFor(home, prov)), { recursive: true });
      fs.writeFileSync(skillFor(home, prov), '---\nname: tldr\n---\n');

      const r = runInstaller(['--uninstall'], home);
      assert.notEqual(r.status, 2, `argv error: ${r.stderr}`);

      assert.equal(fs.existsSync(skillFor(home, prov)), false, `${prov.id}: skill not removed`);
      if (prov.rules && prov.mode === 'file') {
        assert.equal(fs.existsSync(rulesFor(home, prov)), false, `${prov.id}: rule file survived`);
        assert.equal(fs.readFileSync(path.join(path.dirname(rulesFor(home, prov)), 'mine.md'), 'utf8'), 'keep me\n', `${prov.id}: user rule lost`);
      } else if (prov.rules) {
        const text = fs.readFileSync(rulesFor(home, prov), 'utf8');
        assert.equal(countMarkers(text, BEGIN), 0, `${prov.id}: begin marker survived`);
        assert.ok(text.includes('keep this above.'), `${prov.id}: user content above destroyed`);
        assert.ok(text.includes('keep this below.'), `${prov.id}: user content below destroyed`);
      }
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  test(`${prov.id}: dry-run writes nothing`, () => {
    const home = freshHome();
    try {
      const r = runInstaller(['--only', prov.id, '--dry-run'], home);
      assert.notEqual(r.status, 2);
      assert.equal(fs.existsSync(skillFor(home, prov)), false, `${prov.id}: dry-run copied skill`);
      if (prov.rules) assert.equal(fs.existsSync(rulesFor(home, prov)), false, `${prov.id}: dry-run created AGENTS.md`);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
}

test('shared skills dir: a Goose install does not make Warp look installed', () => {
  const home = freshHome();
  try {
    assert.equal(runInstaller(['--only', 'goose'], home).status, 0);
    const out = runInstaller(['status'], home).stdout;
    assert.match(out, /Block Goose/);
    assert.doesNotMatch(out, /Warp/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('Pi reuses explicit fleet home rules without creating a local duplicate', () => {
  const home = freshHome();
  const global = path.join(home, 'AGENTS.md');
  const local = path.join(home, '.pi', 'agent', 'AGENTS.md');
  const block = FLEET_BLOCK;
  try {
    const shared = path.join(home, 'shared-agents.md');
    fs.writeFileSync(shared, block);
    if (process.platform === 'win32') fs.copyFileSync(shared, global);
    else fs.symlinkSync(shared, global);
    for (const args of [['--dry-run'], [], ['--force']]) {
      const result = runInstaller(['--only', 'pi', '--no-hooks', ...args], home);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(fs.existsSync(local), false);
      assert.equal(fs.readFileSync(global, 'utf8'), block);
      assert.equal(fs.readFileSync(shared, 'utf8'), block);
      if (process.platform !== 'win32') assert.equal(fs.readlinkSync(global), shared);
    }
    assert.ok(fs.existsSync(path.join(path.dirname(local), 'skills', 'tldr', 'SKILL.md')));
    const status = runInstaller(['status', '--only', 'pi'], home);
    assert.equal(status.status, 0, status.stderr);
    assert.match(status.stdout, /home rules/);
    fs.writeFileSync(local, '# Local user instructions\n');
    assert.equal(runInstaller(['--only', 'pi', '--no-hooks'], home).status, 0);
    assert.equal(fs.readFileSync(local, 'utf8'), '# Local user instructions\n');
    assert.equal(runInstaller(['--only', 'pi', '--uninstall'], home).status, 0);
    assert.equal(fs.readFileSync(global, 'utf8'), block);
    assert.equal(fs.readFileSync(local, 'utf8'), '# Local user instructions\n');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('Feynman and Pi Roam reuse fleet home rules too', () => {
  const home = freshHome();
  try {
    fs.writeFileSync(path.join(home, 'AGENTS.md'), FLEET_BLOCK);
    for (const [id, local] of [
      ['feynman', path.join(home, '.feynman', 'agent', 'AGENTS.md')],
      ['pi-roam', path.join(home, '.config', 'pi', 'AGENTS.md')],
    ]) {
      const result = runInstaller(['--only', id, '--no-hooks'], home);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(fs.existsSync(local), false, `${id} wrote a duplicate local rules file`);
      assert.ok(fs.existsSync(path.join(path.dirname(local), 'skills', 'tldr', 'SKILL.md')));
      const status = runInstaller(['status', '--only', id], home);
      assert.equal(status.status, 0, status.stderr);
      assert.match(status.stdout, /home rules/);
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('Pi falls back to local rules for an incomplete home block', () => {
  const home = freshHome();
  try {
    fs.writeFileSync(path.join(home, 'AGENTS.md'), `${FLEET_BEGIN}\nTLDR MODE ACTIVE — level: ultra\n`);
    const result = runInstaller(['--only', 'pi', '--no-hooks'], home);
    assert.equal(result.status, 0, result.stderr);
    assert.match(fs.readFileSync(path.join(home, '.pi', 'agent', 'AGENTS.md'), 'utf8'), /level: ultra/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('Pi does not trust a closed fleet block that carries only the marker', () => {
  const home = freshHome();
  try {
    const partial = `${FLEET_BEGIN}\nTLDR MODE ACTIVE — level: ultra\n${FLEET_END}\n`;
    fs.writeFileSync(path.join(home, 'AGENTS.md'), partial);
    const result = runInstaller(['--only', 'pi', '--no-hooks'], home);
    assert.equal(result.status, 0, result.stderr);
    assert.match(fs.readFileSync(path.join(home, '.pi', 'agent', 'AGENTS.md'), 'utf8'), /level: ultra/);
    assert.equal(fs.readFileSync(path.join(home, 'AGENTS.md'), 'utf8'), partial);
    const status = runInstaller(['status', '--only', 'pi'], home);
    assert.equal(status.status, 0, status.stderr);
    assert.doesNotMatch(status.stdout, /home rules/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('dsh: DSH_HOME relocates the install and uninstall target', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-dsh-home-'));
  const dshHome = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-dsh-env-'));
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), DSH_HOME: dshHome };
  const run = (...a) => spawnSync(process.execPath, [INSTALLER, ...a, '--only', 'dsh', '--non-interactive'], { env, encoding: 'utf8' });
  run();
  assert.ok(fs.existsSync(path.join(dshHome, 'AGENTS.md')), 'installed under DSH_HOME');
  assert.equal(fs.existsSync(path.join(home, '.dsh')), false, 'default dir untouched');
  run('--uninstall');
  assert.equal(fs.existsSync(path.join(dshHome, 'AGENTS.md')), false, 'uninstall followed DSH_HOME');
});

test('dsh: uninstall without DSH_HOME still cleans an install made with it', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-dsh-h-'));
  const dshHome = fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-dsh-e-'));
  const base = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') };
  const run = (env, ...a) => spawnSync(process.execPath, [INSTALLER, ...a, '--only', 'dsh', '--non-interactive'], { env, encoding: 'utf8' });
  run({ ...base, DSH_HOME: dshHome });
  assert.ok(fs.existsSync(path.join(dshHome, 'AGENTS.md')));
  run({ ...base, DSH_HOME: dshHome }, '--uninstall');
  assert.equal(fs.existsSync(path.join(dshHome, 'AGENTS.md')), false);
});
