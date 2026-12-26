// Slash-command registration contract for commands/*.
//
// Claude Code resolves a slash command by scanning commands/*.md (YAML
// frontmatter) BEFORE the UserPromptSubmit hook ever sees the prompt — it
// ignores commands/*.toml entirely (TOML is the Gemini extension format).
// TLDR ships exactly one command, /tldr (level switch via /tldr <arg>), so it
// MUST ship BOTH formats:
//   commands/tldr.md    — Claude Code plugin command
//   commands/tldr.toml  — Gemini CLI extension command

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseModeChange } from '../../src/hooks/tldr-config.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const COMMANDS_DIR = path.join(REPO_ROOT, 'commands');

test('expanded opencode commands honor the leading level and the configured default', (t) => {
  const previous = process.env.TLDR_DEFAULT_MODE;
  t.after(() => {
    if (previous === undefined) delete process.env.TLDR_DEFAULT_MODE;
    else process.env.TLDR_DEFAULT_MODE = previous;
  });
  const template = fs.readFileSync(path.join(REPO_ROOT, 'src/plugins/tldr-opencode/commands/tldr.md'), 'utf8')
    .replace(/^---[\s\S]*?---\n/, '');
  const parse = (args) => parseModeChange(template.replace('$ARGUMENTS', args), { commandTemplate: true });
  process.env.TLDR_DEFAULT_MODE = 'lite';
  assert.deepEqual(parse(''), { action: 'set', mode: 'lite' });
  process.env.TLDR_DEFAULT_MODE = 'off';
  assert.deepEqual(parse(''), { action: 'set', mode: 'ultra' });
  assert.deepEqual(parse('full\nstop tldr'), { action: 'set', mode: 'full' });
  assert.equal(parse('"off"'), null);
});

test('commands/ ships exactly tldr.md and tldr.toml', () => {
  assert.deepEqual(fs.readdirSync(COMMANDS_DIR).sort(), ['tldr.md', 'tldr.toml']);
});

test('commands/tldr.md has YAML frontmatter with a non-empty description', () => {
  const body = fs.readFileSync(path.join(COMMANDS_DIR, 'tldr.md'), 'utf8');
  assert.ok(body.startsWith('---\n'), 'tldr.md must start with YAML frontmatter (---)');
  const fm = body.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(fm, 'tldr.md frontmatter must be closed with ---');
  const desc = fm[1].match(/^description:\s*(.+)$/m);
  assert.ok(desc && desc[1].trim().length > 0, 'tldr.md must declare a non-empty description');
});

test('commands/tldr.toml declares a description and prompt for Gemini', () => {
  const body = fs.readFileSync(path.join(COMMANDS_DIR, 'tldr.toml'), 'utf8');
  assert.match(body, /^\s*description\s*=\s*"[^"\n]+"/m);
  assert.match(body, /^prompt = '''\n[^']*\{\{args\}\}/m);
  assert.equal(body.split("'''").length, 3, 'the prompt must not contain the closing quotes');
});

test('command .md body uses $ARGUMENTS, never the TOML {{args}} placeholder', () => {
  const body = fs.readFileSync(path.join(COMMANDS_DIR, 'tldr.md'), 'utf8');
  assert.ok(!body.includes('{{args}}'), 'commands/tldr.md contains {{args}}; Claude Code substitutes $ARGUMENTS.');
});
