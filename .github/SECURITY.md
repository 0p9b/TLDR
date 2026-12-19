# Security policy

## Report a vulnerability

Report it through a [private security advisory](https://github.com/0p9b/TLDR/security/advisories/new), not a public issue. We aim to answer within 7 days.

Only the latest release and the `main` branch get fixes.

## What TLDR runs

TLDR is text that tells an agent how to answer, plus small scripts that load it:

- The rules and the skill are Markdown. They contain no code.
- The hooks, the opencode plugin and the Pi extension are JavaScript that runs inside your agent. They read and write local files only.
- The installer runs once, when you start it. It edits the settings and rules files of your agents.

Read [`bin/install.js`](../bin/install.js), [`install.sh`](../install.sh) and [`src/hooks/`](../src/hooks) before you run them if you want to check. From a clone, `node bin/install.js --dry-run` prints every change first.

## Privacy

TLDR has no telemetry, no analytics, no account and no server. It uploads nothing.

### Network requests

After the install, TLDR makes no network requests. It works offline. These commands download something:

| Command | What it downloads |
|---|---|
| `npx --allow-git=root -y github:0p9b/TLDR` | The current `main` from GitHub |
| `install.sh`, piped from the web | The prompt, the `/tldr` command and the skill from GitHub, at the latest release |
| `install-full.sh` or `install.ps1`, piped from the web | The latest release from GitHub |
| `update` | TLDR from GitHub, with `git` |
| Any install for Claude Code, Gemini CLI or an `npx skills` agent | What `claude plugin`, `gemini extensions` or `npx skills` fetch from their own sources |

`--allow-git=root` and `--allow-remote=root` allow that one package for that one command. They don't change your npm settings.

If the installer runs without the rest of the repository beside it, it downloads the hook files from a fixed release. It checks each file against a SHA-256 list and stops if one differs.

To install without network access, clone the repository inside your network and run `node bin/install.js` there. Agents that install through their own plugin command still need their source.

### Files on your machine

TLDR writes to your agents' folders and to `~/.tldr/`. The install guide lists [every place](../docs/INSTALL.md#what-the-installer-writes-and-downloads). The hooks store one word per chat, its level, and never your messages.

To remove everything, see [Uninstall](../docs/INSTALL.md#uninstall).

## Antivirus warnings

Windows Defender or SmartScreen can warn about `install.ps1`, because it is a script from the internet that writes to settings folders. To avoid piping a script into your shell, clone the repository, read the code, and run `node bin/install.js`.
