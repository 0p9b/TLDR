'use strict';
// Every agent the installer knows: how to detect it and how to install it.
// Adding an agent is one row here. Edit this table only; the docs gate counts it.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { hasCmd } = require('./process');
const { expandHome } = require('./paths');

// Detection rules:
//   - `command:<bin>` — bin on PATH. Most reliable signal.
//   - `vscode-ext:<needle>` / `cursor-ext:<needle>` — extension dir name match.
//   - `jetbrains-plugin:<needle>` — JetBrains plugin dir match.
//   - `macapp:<name>` — macOS app bundle in /Applications or ~/Applications.
//   - `dir:<path>` / `file:<path>` — kept ONLY for agents that ship no CLI
//      and no extension marker (true dir-only signal).
//
// `soft: true` means detection is best-effort (config-dir only or no
// reliable probe). Soft providers are EXCLUDED from auto-detect and only
// install when the user passes `--only <id>`. This stops the installer from
// firing `npx skills add ...` against agents the user has never installed
// just because some other tool created `~/.foo` along the way.
const PROVIDERS = [
  { id: 'claude',     label: 'Claude Code',         mech: 'claude plugin install',  activation: 'first',  detect: 'command:claude' },
  { id: 'gemini',     label: 'Gemini CLI',          mech: 'gemini extensions install',  activation: 'first',  detect: 'command:gemini' },
  { id: 'opencode',   label: 'opencode',            mech: 'native opencode plugin',  activation: 'first',  detect: 'command:opencode' },
  { id: 'openclaw',   label: 'OpenClaw',            mech: 'workspace skill + SOUL.md',  activation: 'first',  detect: 'command:openclaw||dir:$HOME/.openclaw/workspace' },
  { id: 'hermes',     label: 'Hermes Agent',        mech: 'native hermes SOUL.md + productivity skills',  activation: 'first',  detect: 'command:hermes' },
  { id: 'codex',      label: 'Codex CLI',           mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:codex',           native: { dir: '$HOME/.codex',    rules: 'AGENTS.md', skills: 'skills', hooks: { file: 'hooks.json', style: 'claude', trust: 'run /hooks in Codex to trust the new TLDR hooks (Codex skips untrusted hooks)' } } },
  { id: 'pi',         label: 'Pi Coding Agent',     mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:pi||command:pi-bolt',              native: { dir: '$HOME/.pi/agent', rules: 'AGENTS.md', skills: 'skills', piExtension: true, piHomeRules: true } },
  // Feynman bundles Pi's runtime and points it at ~/.feynman/agent.
  { id: 'feynman',    label: 'Feynman',             mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:feynman||dir:$HOME/.feynman/agent', native: { dir: '$HOME/.feynman/agent', rules: 'AGENTS.md', skills: 'skills', piHomeRules: true } },
  // Pi Roam is a Mac app (no CLI) that reads ~/.config/pi once per machine.
  { id: 'pi-roam',    label: 'Pi Roam',             mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'macapp:Pi Roam||dir:$HOME/.config/pi',     native: { dir: '$HOME/.config/pi', rules: 'AGENTS.md', skills: 'skills', piHomeRules: true } },
  { id: 'grok',       label: 'Grok Build CLI',      mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:grok||dir:$HOME/.grok/build-desktop', native: { dir: '$HOME/.grok',     rules: 'AGENTS.md', skills: 'skills', hooks: { file: 'hooks/tldr.json', style: 'claude' } } },
  // oh-my-pi (omp): loads a user-scope AGENTS.md and auto-discovers skills from
  // <agentDir>/skills. Default agent dir is ~/.omp/agent; it becomes
  // ~/.omp/profiles/<name>/agent only when OMP_PROFILE/PI_PROFILE is set — the
  // installer targets the default (~/.omp/agent).
  { id: 'omp',        label: 'oh-my-pi',            mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:omp||dir:$HOME/.omp/agent', native: { dir: '$HOME/.omp/agent', rules: 'AGENTS.md', skills: 'skills' } },
  // Prime Agent, dsh, ZCode: user-global AGENTS.md + <dir>/skills (ZCode also wires SessionStart in cli/config.json).
  { id: 'prime',      label: 'Prime Agent',         mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:prime-agent||dir:$HOME/.prime/agent', native: { dir: '$HOME/.prime/agent', rules: 'AGENTS.md', skills: 'skills' } },
  { id: 'dsh',        label: 'dsh',                 mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'dir:$HOME/.dsh',          native: { dir: '$HOME/.dsh', env: 'DSH_HOME', rules: 'AGENTS.md', skills: 'skills' } },
  { id: 'zcode',      label: 'ZCode',               mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'dir:$HOME/.zcode',        native: { dir: '$HOME/.zcode', rules: 'AGENTS.md', skills: 'skills', hooks: { file: 'cli/config.json', style: 'zcode' } } },
  // Vibe, Lite Agent and A0 Lite read a user-global AGENTS.md into every session.
  { id: 'mistral',    label: 'Mistral Vibe',        mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:vibe||command:mistral', native: { dir: '$HOME/.vibe', rules: 'AGENTS.md', skills: 'skills' } },
  { id: 'lite-agent', label: 'Lite Agent',          mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:lite-agent',      native: { dir: '$HOME/.lite-agent', rules: 'AGENTS.md', skills: 'skills' } },
  { id: 'a0lite',     label: 'A0 Lite',             mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:a0lite',          native: { dir: '$HOME/.a0lite/config/.a0lite', rules: 'AGENTS.md', skills: 'skills' } },

  // IDE / VS Code-family — extension probes are precise. Cursor/Windsurf also
  // ship CLI binaries; we drop the dir fallback because the dir lingers after
  // uninstall and false-positives heavily.
  { id: 'cursor',     label: 'Cursor',              mech: 'native skill (per-repo rules)',  activation: 'first',  detect: 'command:cursor-agent||command:cursor||macapp:Cursor', native: { dir: '$HOME/.cursor', skills: 'skills', rules: null, hooks: { file: 'hooks.json', style: 'cursor' } } },
  // Windsurf (now Devin Desktop) legacy Cascade rule paths could not be verified; skill-only.
  { id: 'windsurf',   label: 'Windsurf',            mech: 'npx skills add (windsurf)',  activation: 'session', detect: 'command:windsurf||macapp:Windsurf', profile: 'windsurf' },
  { id: 'cline',      label: 'Cline',               mech: 'native CLINE.md + skill',  activation: 'first',  detect: 'vscode-ext:cline',        native: { dir: '$HOME/.cline', rules: 'CLINE.md', skills: 'skills' } },
  // Continue, Roo, Augment and Kiro load every *.md in a rules folder; the file is ours, so rulesMode: 'file'.
  { id: 'continue',   label: 'Continue',            mech: 'native rules + skill',  activation: 'first',  detect: 'vscode-ext:continue.continue||vscode-ext:continue', native: { dir: '$HOME/.continue', rules: 'rules/tldr.md', rulesMode: 'file', skills: 'skills', hooks: { file: 'settings.json', style: 'claude' } } },
  // Kilo reads rules from ~/.config/kilo but skills from ~/.kilo/skills.
  { id: 'kilo',       label: 'Kilo Code',           mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'vscode-ext:kilocode', native: { dir: '$HOME/.config/kilo', rules: 'AGENTS.md', skillsDir: '$HOME/.kilo/skills' } },
  { id: 'roo',        label: 'Roo Code',            mech: 'native rules + skill',  activation: 'first',  detect: 'vscode-ext:roo||vscode-ext:rooveterinaryinc.roo-cline||cursor-ext:roo', native: { dir: '$HOME/.roo', rules: 'rules/tldr.md', rulesMode: 'file', skills: 'skills' } },
  { id: 'augment',    label: 'Augment Code',        mech: 'native rules + skill',  activation: 'first',  detect: 'vscode-ext:augment||jetbrains-plugin:augment', native: { dir: '$HOME/.augment', rules: 'rules/tldr.md', rulesMode: 'file', skills: 'skills' } },

  // GitHub Copilot CLI — `gh` is not Copilot; `copilot` is the Copilot CLI binary.
  { id: 'copilot',    label: 'GitHub Copilot',      mech: 'native instructions + skill',  activation: 'first',  detect: 'command:copilot', native: { dir: '$HOME/.copilot', rules: 'copilot-instructions.md', skills: 'skills', hooks: { file: 'hooks/tldr.json', style: 'copilot' } } },

  // CLI agents — the binary is the probe; file/dir fallbacks only where the
  // agent ships a GUI or a config file of its own.
  { id: 'aider-desk', label: 'Aider Desk',          mech: 'npx skills add (aider-desk)',  activation: 'session', detect: 'command:aider', profile: 'aider-desk' },
  { id: 'amp',        label: 'Sourcegraph Amp',     mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:amp',             native: { dir: '$HOME/.config/amp', rules: 'AGENTS.md', skills: 'skills' } },
  { id: 'bob',        label: 'IBM Bob',             mech: 'native rules + skill',  activation: 'first',  detect: 'command:bob',             native: { dir: '$HOME/.bob', rules: 'rules/tldr.md', rulesMode: 'file', skills: 'skills', hooks: { file: 'settings/settings.json', style: 'claude' } } },
  { id: 'crush',      label: 'Crush',               mech: 'native CRUSH.md + skill',  activation: 'first',  detect: 'command:crush',           native: { dir: '$HOME/.config/crush', rules: 'CRUSH.md', skills: 'skills' } },
  { id: 'devin',      label: 'Devin (terminal)',    mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:devin',           native: { dir: '$HOME/.config/devin', rules: 'AGENTS.md', skills: 'skills', hooks: { file: 'config.json', style: 'claude-json' } } },
  { id: 'droid',      label: 'Droid (Factory)',     mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:droid',           native: { dir: '$HOME/.factory', rules: 'AGENTS.md', skills: 'skills', hooks: { file: 'hooks.json', style: 'droid' } } },
  { id: 'forgecode',  label: 'ForgeCode',           mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:forge',           native: { dir: '$HOME/.forge', rules: 'AGENTS.md', skills: 'skills' } },
  // Goose and Warp read the shared ~/.agents/skills folder; Warp also indexes ~/.agents/AGENTS.md.
  { id: 'goose',      label: 'Block Goose',         mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:goose',           native: { dir: '$HOME/.config/goose', rules: 'AGENTS.md', skillsDir: '$HOME/.agents/skills' } },
  { id: 'iflow',      label: 'iFlow CLI',           mech: 'native IFLOW.md + skill',  activation: 'first',  detect: 'command:iflow',           native: { dir: '$HOME/.iflow', rules: 'IFLOW.md', skills: 'skills' } },
  { id: 'kiro',       label: 'Kiro CLI',            mech: 'native rules + skill',  activation: 'first',  detect: 'command:kiro-cli||command:kiro', native: { dir: '$HOME/.kiro', rules: 'steering/tldr.md', rulesMode: 'file', skills: 'skills' } },
  { id: 'openhands',  label: 'OpenHands',           mech: 'npx skills add (openhands)',  activation: 'session', detect: 'command:openhands', profile: 'openhands' },
  { id: 'qwen',       label: 'Qwen Code',           mech: 'native QWEN.md + skill',  activation: 'first',  detect: 'command:qwen',            native: { dir: '$HOME/.qwen', rules: 'QWEN.md', skills: 'skills', hooks: { file: 'settings.json', style: 'qwen' } } },
  { id: 'rovodev',    label: 'Atlassian Rovo Dev',  mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:rovodev||command:acli||file:$HOME/.rovodev/config.yml', native: { dir: '$HOME/.rovodev', rules: 'AGENTS.md', skills: 'skills' } },
  { id: 'tabnine',    label: 'Tabnine CLI',         mech: 'native TABNINE.md + skill',  activation: 'first',  detect: 'command:tabnine||file:$HOME/.tabnine/agent/settings.json', native: { dir: '$HOME/.tabnine/agent', rules: 'TABNINE.md', skills: 'skills' } },
  { id: 'trae',       label: 'Trae',                mech: 'native user_rules + skill',  activation: 'first',  detect: 'command:trae',            native: { dir: '$HOME/.trae', rules: 'user_rules', skills: 'skills', hooks: { file: 'hooks.json', style: 'trae' } } },
  { id: 'warp',       label: 'Warp',                mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:warp||command:oz', native: { dir: '$HOME/.warp', rules: '$HOME/.agents/AGENTS.md', skillsDir: '$HOME/.agents/skills' } },
  { id: 'replit',     label: 'Replit Agent',        mech: 'npx skills add (replit)',  activation: 'session', detect: 'command:replit', profile: 'replit' },

  // Junie and Qoder ship CLI binaries (`junie`, `qoder`); the JetBrains-plugin
  // probe for junie fired on stale caches and is gone.
  { id: 'junie',      label: 'JetBrains Junie',     mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:junie',           native: { dir: '$HOME/.junie', rules: 'AGENTS.md', skills: 'skills' } },
  { id: 'qoder',      label: 'Qoder',               mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:qoder||dir:$HOME/.qoder/skills', native: { dir: '$HOME/.qoder', rules: 'AGENTS.md', skills: 'skills', hooks: { file: 'settings.json', style: 'claude-json' } } },
  { id: 'antigravity',label: 'Google Antigravity',  mech: 'native AGENTS.md + skill',  activation: 'first',  detect: 'command:agy||dir:$HOME/.gemini/antigravity', native: { dir: '$HOME/.gemini/config', rules: 'AGENTS.md', skills: 'skills', hooks: { file: 'hooks.json', style: 'antigravity' } } },
];

function vscodeExtPresent(needle) {
  const home = os.homedir();
  const roots = [
    path.join(home, '.vscode/extensions'),
    path.join(home, '.vscode-server/extensions'),
    path.join(home, '.cursor/extensions'),
    path.join(home, '.windsurf/extensions'),
  ];
  const re = new RegExp(needle, 'i');
  for (const r of roots) {
    if (!fs.existsSync(r)) continue;
    let entries;
    try { entries = fs.readdirSync(r); } catch (_) { continue; }
    if (entries.some(e => re.test(e))) return true;
  }
  return false;
}

function jetbrainsPluginPresent(needle) {
  const home = os.homedir();
  const roots = [
    path.join(home, 'Library/Application Support/JetBrains'),
    path.join(home, '.config/JetBrains'),
  ];
  const re = new RegExp(needle, 'i');
  for (const r of roots) {
    if (!fs.existsSync(r)) continue;
    let names;
    try { names = fs.readdirSync(r, { recursive: true }); } catch (_) { continue; }
    if (names.some(p => re.test(path.basename(p)))) return true;
  }
  return false;
}

function macAppPresent(name) {
  if (process.platform !== 'darwin') return false;
  const candidates = [
    `/Applications/${name}.app`,
    path.join(os.homedir(), 'Applications', `${name}.app`),
  ];
  return candidates.some(p => fs.existsSync(p));
}

function detectMatch(spec) {
  if (!spec) return false;
  for (const clause of spec.split('||')) {
    const c = clause.trim();
    if (!c) continue;
    const colon = c.indexOf(':');
    const kind = colon === -1 ? c : c.slice(0, colon);
    const val  = colon === -1 ? '' : expandHome(c.slice(colon + 1));
    let ok = false;
    switch (kind) {
      case 'command':           ok = hasCmd(val); break;
      case 'dir':               ok = safeStat(val, 'isDirectory'); break;
      case 'file':              ok = safeStat(val, 'isFile'); break;
      case 'macapp':            ok = macAppPresent(val); break;
      case 'vscode-ext':        ok = vscodeExtPresent(val); break;
      case 'jetbrains-plugin':  ok = jetbrainsPluginPresent(val); break;
    }
    if (ok) return true;
  }
  return false;
}

function safeStat(p, method) {
  try { return fs.statSync(p)[method](); } catch (_) { return false; }
}

const isDetected = (prov) => detectMatch(prov.detect);

module.exports = { PROVIDERS, isDetected };
