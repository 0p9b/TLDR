'use strict';
// Single source of truth for every artifact name the installer writes and the
// uninstaller removes.

// TLDR skill suite copied into every native agent's skills dir.
const SKILL_DIRS = [
  'tldr',
];

const OPENCODE_COMMAND_FILES = ['tldr.md'];
// plugin.js is for opencode v1, index.js for v2; chats.js is what they share.
const OPENCODE_PLUGIN_FILES = ['plugin.js', 'index.js', 'chats.js', 'package.json'];
const OPENCODE_PLUGIN_REL = './plugins/tldr/plugin.js';

// The GitHub repo, and the version that installs without a clone download the
// hook scripts from. src/hooks/*.{sh,ps1} carry the same default.
//
// Pin downloads to something IMMUTABLE, a release tag or a full commit hash,
// never the moving `main`. The integrity manifest (checksums.sha256) comes from
// this SAME ref, so a push to main cannot rewrite a hook and its recorded
// checksum together. It must name a version that has every file in HOOK_FILES. Move it
// only to a commit whose checksums.sha256 is up to date. Override with TLDR_REF
// to test another version.
const REPO = '0p9b/TLDR';
const PINNED_REF = process.env.TLDR_REF || 'v0.22.0';

// Hook files to copy. Statusline ships in both .sh (macOS/Linux) and .ps1
// (Windows) flavors — copy both regardless of host OS so a roaming
// $CLAUDE_CONFIG_DIR (e.g. dotfiles repo) keeps working across platforms.
const HOOK_FILES = [
  'package.json',
  'tldr-config.js',
  'tldr-ruleset.js',
  'tldr-session.js',
  'tldr-hook-input.js',
  'tldr-activate.js',
  'tldr-mode-tracker.js',
  'tldr-statusline.sh',
  'tldr-statusline.ps1',
];

// What the opencode plugin and the Pi extension need of those.
const SESSION_MODULES = ['tldr-config.js', 'tldr-ruleset.js', 'tldr-session.js'];

// What installs up to v0.21.0 put straight into ~/.claude/hooks/. Install moves
// them to hooks/tldr/; uninstall removes them from both places.
const LEGACY_FLAT_HOOK_FILES = [
  'package.json',
  'tldr-config.js',
  'tldr-instructions.js',
  'tldr-activate.js',
  'tldr-mode-tracker.js',
  'tldr-statusline.sh',
  'tldr-statusline.ps1',
  'tldr-stats.js',
  'tldrcrew-model-overrides.js',
];

// What installs up to v0.21.0 put in an agent's folder for features TLDR no
// longer has. Install and uninstall remove the copies nobody has edited.
const RETIRED_SKILL_DIRS = [
  'tldr-commit', 'tldr-review', 'tldr-help', 'tldr-stats', 'tldr-compress', 'tldrcrew', 'tldr-update',
];
const RETIRED_OPENCODE_FILES = [
  ...['commit', 'review', 'compress', 'stats', 'help', 'update'].map(n => `commands/tldr-${n}.md`),
  ...['investigator', 'builder', 'reviewer'].map(n => `agents/tldrcrew-${n}.md`),
];

// Names our hooks/tldr/ and extension folders held in earlier versions.
const RETIRED_HOOK_FILES = ['tldr-instructions.js'];

// Command markers identifying our entries in Claude's settings.json hooks.
const CLAUDE_HOOK_MARKERS = ['tldr-activate.js', 'tldr-mode-tracker.js', 'tldr-stats.js'];

// Scripts copied for native agents that have their own hook system (no
// statusline).
const AGENT_HOOK_SCRIPTS = HOOK_FILES.filter(f => !/^tldr-statusline/.test(f));

// OpenClaw: skill folder under <workspace>/skills/, the fenced block appended to
// <workspace>/SOUL.md, and the bootstrap snippet source (repo-relative).
const OPENCLAW_SKILL_NAME = 'tldr';
const OPENCLAW_SOUL_MARK_BEGIN = '<!-- tldr-begin -->';
const OPENCLAW_SOUL_MARK_END = '<!-- tldr-end -->';
const OPENCLAW_BOOTSTRAP_REL = 'src/rules/tldr-openclaw-bootstrap.md';

module.exports = {
  REPO,
  PINNED_REF,
  SKILL_DIRS,
  OPENCODE_COMMAND_FILES,
  OPENCODE_PLUGIN_FILES,
  OPENCODE_PLUGIN_REL,
  HOOK_FILES,
  SESSION_MODULES,
  RETIRED_HOOK_FILES,
  RETIRED_SKILL_DIRS,
  RETIRED_OPENCODE_FILES,
  LEGACY_FLAT_HOOK_FILES,
  CLAUDE_HOOK_MARKERS,
  AGENT_HOOK_SCRIPTS,
  OPENCLAW_SKILL_NAME,
  OPENCLAW_SOUL_MARK_BEGIN,
  OPENCLAW_SOUL_MARK_END,
  OPENCLAW_BOOTSTRAP_REL,
};
