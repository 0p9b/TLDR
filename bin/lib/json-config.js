'use strict';
// Edits to a JSON or JSONC config file that belongs to the user: Claude's
// settings.json, opencode.json(c), and each agent's hook file.
//
// Rules every caller gets:
//   - a file we cannot parse, or whose root is not an object, is left alone;
//   - nothing to change means nothing is written;
//   - the first version we ever change is kept as <file>.bak;
//   - edits are patched in place, so comments and formatting survive. Only when
//     a patch cannot be proven safe is the file rewritten, and a commented
//     original is then also kept as <file>.jsonc.bak;
//   - removing our entries puts the original bytes back when nothing else
//     changed since the install, and deletes a file only we had written.

const fs = require('fs');
const path = require('path');
const { isDeepStrictEqual } = require('util');
const { stripJsonComments, hasJsoncComments } = require('./settings');
const { patchJsonc } = require('./jsonc-patch');

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

// state: 'missing' | 'broken' | 'not-object' | 'ok'
function readConfig(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (e) { return { state: e.code === 'ENOENT' ? 'missing' : 'broken', text: null, data: {} }; }
  if (!text.trim()) return { state: 'ok', text, data: {} };
  let data;
  try { data = JSON.parse(stripJsonComments(text.replace(/^\uFEFF/, ''))); }
  catch (_) { return { state: 'broken', text, data: {} }; }
  return isObj(data) ? { state: 'ok', text, data } : { state: 'not-object', text, data };
}

function commentsOf(text) {
  return (text.match(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g) || []).filter(t => t[0] === '/');
}

function render(file, before, after, { io, note }) {
  if (before.text !== null && before.text.trim()) {
    const keys = Object.keys({ ...before.data, ...after })
      .filter(k => !isDeepStrictEqual(before.data[k], after[k]));
    const patched = patchJsonc(before.text, after, keys);
    if (patched !== null) return patched;
    if (hasJsoncComments(file)) {
      io.copyFileExcl(file, file + '.jsonc.bak');
      note(`  ${path.basename(file)} has comments; original kept as ${file}.jsonc.bak`);
    }
  }
  return JSON.stringify(after, null, 2) + '\n';
}

// Never loosen the permissions of a file that already exists.
function modeFor(file, mode) {
  try { return (fs.statSync(file).mode & mode) | 0o600; } catch (_) { return mode; }
}

// `edit(data)` mutates a copy. Returns 'written', 'unchanged', 'broken' or
// 'not-object'.
function editConfig(file, edit, { io, note, mode }) {
  const before = readConfig(file);
  if (before.state === 'broken' || before.state === 'not-object') return before.state;
  const after = clone(before.data);
  edit(after);
  if (before.state === 'ok' && isDeepStrictEqual(before.data, after)) return 'unchanged';
  io.mkdirp(path.dirname(file));
  if (before.state === 'ok') io.copyFileExcl(file, file + '.bak');
  io.atomicWrite(file, render(file, before, after, { io, note }), modeFor(file, mode));
  return 'written';
}

// Empty containers carry no meaning in these files, so they don't count as a
// difference between "before TLDR" and "after removing TLDR".
function withoutEmpties(v) {
  if (!isObj(v)) return v;
  const out = {};
  for (const [k, val] of Object.entries(v)) {
    const next = withoutEmpties(val);
    const empty = Array.isArray(next) ? next.length === 0 : isObj(next) && Object.keys(next).length === 0;
    if (!empty) out[k] = next;
  }
  return out;
}

// Take our entries out. `holds(data)` says whether any are there; `prune(data)`
// removes them; `tidy(data)` drops schema boilerplate that means nothing alone.
// Returns 'absent' (file not touched), 'pruned', 'removed', 'broken' or
// 'not-object'.
function pruneConfig(file, { holds, prune, tidy = () => {} }, { io, note, mode }) {
  const before = readConfig(file);
  if (before.state === 'missing') return 'absent';
  if (before.state !== 'ok') return before.state;
  if (!holds(before.data)) return 'absent';
  const after = clone(before.data);
  prune(after);
  const meaning = (data) => { const d = withoutEmpties(clone(data)); tidy(d); return withoutEmpties(d); };
  const comments = commentsOf(before.text);

  const original = readConfig(file + '.bak');
  if (original.state === 'ok' &&
      isDeepStrictEqual(meaning(original.data), meaning(after)) &&
      isDeepStrictEqual(commentsOf(original.text), comments)) {
    io.atomicWrite(file, original.text, modeFor(file, mode));
    return 'pruned';
  }
  if (original.state === 'missing' && !comments.length && Object.keys(meaning(after)).length === 0) {
    return io.unlink(file) ? 'removed' : 'broken';
  }
  // Older installers kept no .bak, so a commented file gets its copy here.
  if (original.state === 'missing' && comments.length) io.copyFileExcl(file, file + '.jsonc.bak');
  io.atomicWrite(file, render(file, before, after, { io, note }), modeFor(file, mode));
  return 'pruned';
}

module.exports = { readConfig, editConfig, pruneConfig };
