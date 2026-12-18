#!/usr/bin/env node
'use strict';

// Writes every file that carries TLDR rules from src/hooks/tldr-ruleset.js.
//
//   node scripts/build-rules.js           write the files
//   node scripts/build-rules.js --check   exit 1 if any file is out of date
//
// Don't edit those files by hand; the test suite runs --check.

const fs = require('fs');
const path = require('path');
const { render, reminder, DEFAULT_LEVEL, TAGLINE } = require('../src/hooks/tldr-ruleset');
const { OPENCLAW_SOUL_MARK_BEGIN, OPENCLAW_SOUL_MARK_END } = require('../bin/lib/manifest');

const ROOT = path.join(__dirname, '..');

const frontmatter = (fields, text) =>
  `---\n${Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${text}\n`;

// Replace the value of every `"key": "..."` in a JSON file, keeping its layout.
const jsonValue = (key, value) => (old) => {
  const re = new RegExp(`("${key}":\\s*)"(?:[^"\\\\]|\\\\.)*"`, 'g');
  if (!re.test(old)) throw new Error(`no "${key}" to replace`);
  return old.replace(re, (_, head) => head + JSON.stringify(value));
};

const COMMAND_HELP = 'Switch TLDR level, or answer one message under TLDR rules';
const codexLine = `${reminder(DEFAULT_LEVEL)} Say stop tldr or normal mode to turn it off.`;
if (codexLine.includes("'")) throw new Error('the .codex/hooks.json line is single-quoted in a shell command');

// path -> (current text) => new text
const FILES = {
  'TLDR.md': () => `${render({ form: 'prompt' })}\n`,
  'skills/tldr/SKILL.md': () => `${render({ form: 'skill' })}\n`,
  'src/rules/tldr-activate.md': () => `${render({ form: 'block' })}\n`,
  'src/rules/tldr-openclaw-bootstrap.md': () =>
    `${OPENCLAW_SOUL_MARK_BEGIN}\n${render({ form: 'bootstrap' })}\n${OPENCLAW_SOUL_MARK_END}\n`,
  'commands/tldr.md': () => frontmatter(
    { description: COMMAND_HELP, 'argument-hint': '"[lite|full|ultra|wenyan|off]"' },
    render({ form: 'command' })),
  'src/plugins/tldr-opencode/commands/tldr.md': () => frontmatter(
    { description: COMMAND_HELP },
    render({ form: 'command' })),
  'commands/tldr.toml': () =>
    `description = ${JSON.stringify(COMMAND_HELP)}\nprompt = '''\n${render({ form: 'command-toml' })}\n'''\n`,
  'skills/tldr/agents/openai.yaml': (old) => old
    .replace(/^(\s*short_description: ).*$/m, (_, head) => head + JSON.stringify(TAGLINE)),
  '.codex/hooks.json': jsonValue('command', `echo '${codexLine}'`),
  'gemini-extension.json': jsonValue('description', TAGLINE),
  '.claude-plugin/plugin.json': jsonValue('description', TAGLINE),
  '.claude-plugin/marketplace.json': jsonValue('description', TAGLINE),
};

function main(argv) {
  const check = argv.includes('--check');
  const stale = [];
  for (const [rel, make] of Object.entries(FILES)) {
    const file = path.join(ROOT, rel);
    const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const next = make(old);
    if (next === old) continue;
    stale.push(rel);
    if (!check) fs.writeFileSync(file, next);
  }
  if (!stale.length) console.log('OK: every rules file matches src/hooks/tldr-ruleset.js');
  else if (check) console.error(`out of date, run "node scripts/build-rules.js":\n  ${stale.join('\n  ')}`);
  else console.log(`wrote:\n  ${stale.join('\n  ')}`);
  return check && stale.length ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
