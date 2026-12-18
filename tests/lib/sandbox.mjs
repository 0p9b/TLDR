// Throwaway HOME for installer tests. PATH holds only system tools plus
// optional stubs, so a test never runs (or changes) a real agent CLI.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const INSTALLER = path.join(ROOT, 'bin', 'install.js');

export function sandbox(t) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tldr-sbx-')));
  t.after(() => {
    spawnSync('chmod', ['-R', 'u+rwx', home]);
    fs.rmSync(home, { recursive: true, force: true });
  });
  const bin = path.join(home, '.stub-bin');
  fs.mkdirSync(bin);
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  const env = {
    HOME: home, USERPROFILE: home, TMPDIR: os.tmpdir(), NO_COLOR: '1',
    PATH: `${bin}:/usr/bin:/bin`,
  };
  const p = (...rel) => path.join(home, ...rel);
  return {
    home, env, p,
    // A fake CLI that logs its arguments to ~/.calls and runs `body`.
    stub(name, body = 'exit 0') {
      fs.writeFileSync(path.join(bin, name), `#!/bin/sh\necho "${name} $*" >> "$HOME/.calls"\n${body}\n`, { mode: 0o755 });
    },
    calls: () => (fs.existsSync(p('.calls')) ? fs.readFileSync(p('.calls'), 'utf8').trim().split('\n') : []),
    write(rel, text) { fs.mkdirSync(path.dirname(p(rel)), { recursive: true }); fs.writeFileSync(p(rel), text); },
    read: (rel) => fs.readFileSync(p(rel), 'utf8'),
    exists: (rel) => fs.existsSync(p(rel)),
    install: (...args) => spawnSync(process.execPath, [INSTALLER, ...args, '--non-interactive'], { env, cwd: home, encoding: 'utf8' }),
    sh: (script, ...args) => spawnSync('bash', [path.join(ROOT, script), ...args], { env, cwd: home, encoding: 'utf8' }),
    // Every file under HOME (minus the stubs) with its content.
    snapshot() {
      const out = {};
      const walk = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, e.name);
          if (full === bin || e.name === '.calls') continue;
          if (e.isDirectory()) walk(full);
          else out[path.relative(home, full)] = fs.readFileSync(full, 'utf8');
        }
      };
      walk(home);
      return out;
    },
  };
}
