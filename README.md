<div align="center">
  <a href="https://0p9b.github.io/TLDR/"><img src="docs/assets/android-chrome-192.png" width="112" alt="TLDR owl" /></a>
  <h1>TLDR</h1>
  <p><strong>Verdict first. Filler never.</strong></p>
  <p>Short answers from your AI coding agent, with the code, commands and safety warnings left whole.</p>
  <p>
    <a href="https://github.com/0p9b/TLDR/releases/latest"><img src="https://img.shields.io/github/v/release/0p9b/TLDR?style=flat&color=yellow" alt="Latest release" /></a>
    <a href="https://github.com/0p9b/TLDR/actions"><img src="https://img.shields.io/github/check-runs/0p9b/TLDR/main?style=flat&label=tests" alt="Test status" /></a>
    <a href="docs/INSTALL.md#supported-agents"><img src="https://img.shields.io/badge/agents-45-2c2a26?style=flat" alt="45 supported agents" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/0p9b/TLDR?style=flat" alt="MIT license" /></a>
  </p>
  <p>
    <a href="https://0p9b.github.io/TLDR/"><strong>Try it on the website</strong></a> ·
    <a href="docs/INSTALL.md">Install guide</a> ·
    <a href="docs/HONEST-NUMBERS.md">Numbers</a> ·
    <a href="CHANGELOG.md">Changelog</a>
  </p>
</div>

## Install

You need [Node](https://nodejs.org) 18 or newer.

```bash
npx --allow-git=root -y github:0p9b/TLDR
```

The installer finds the coding agents on your machine and sets up each one. It adds to the rules files you already have and never replaces them. Add `-- --dry-run` to see what it would do first.

Then start a new chat. Claude Code, Codex, Gemini and 38 more agents use TLDR from the first message. In the others, type `/tldr` once per chat.

For one agent, Windows, or an install without Node, see [other ways to install](#other-ways-to-install).

## What changes

> **You:** Why does my React component keep re-rendering?

| | Reply |
|---|---|
| Without TLDR | Sure! I'd be happy to help with that. Your component re-renders because you create a new object on every single render, so the prop is always new as far as React is concerned. I would recommend that you wrap it in `useMemo`, so the reference stays the same between renders. |
| `/tldr lite` | Your component re-renders because you create a new object on every render, so the prop is always new. Wrap it in `useMemo`, so the reference stays the same. |
| `/tldr full` | You create a new object on every render. Wrap it in `useMemo`. |
| `/tldr ultra` | New object every render. `useMemo`. |

We wrote these replies to show the rules. The measured results are [below](#does-it-work).

Four things stay as they are at every level:

- **Safety warnings.** A destructive, irreversible or security-sensitive action always gets a full-sentence warning.
- **Code and tools.** Code, commits, pull requests and tool use stay normal.
- **Your language.** You get replies in the language you write in.
- **Detail on request.** Ask for steps, reasons or length, and you get all of it.

## Choose a level

| Type | Replies |
|---|---|
| `/tldr lite` | Complete sentences, without anything you don't need |
| `/tldr full` | At most two short sentences or fragments. |
| `/tldr ultra` | Bare fragments. One word when one word is enough. This is the default. |
| `/tldr off` | Normal replies. Saying "stop tldr" does the same. |

In Codex, type `$tldr` instead of `/tldr`. A bare command uses your default level, or `ultra` if the default is `off`. Changing the level affects only this chat.

To start every new chat at another level, run:

```bash
npx --allow-git=root -y github:0p9b/TLDR -- config default full
```

That writes `~/.config/tldr/config.json`. `status` shows the level in effect and where it came from. The install guide covers [a default for one repository and the order of precedence](docs/INSTALL.md#set-the-default-level).

## Does it work?

Yes, for prose. We compared TLDR at `ultra`, the default level, with the plain instruction "Answer concisely." on 32 questions in Claude Code.

| Model | Output tokens per reply | Change | Correct answers |
|---|---|---|---|
| Haiku 5.5 | 111, was 410 | 73% fewer | 81%, was 97% |
| Sonnet 5.5 | 83, was 390 | 79% fewer | 97%, was 98% |

On the 31 non-detail prompts, `ultra` averages 17 words on Sonnet 5.5 and 10 words on Haiku 5.5 (41% and 54% shorter than the previous `ultra` wording). On small models like Haiku 5.5, `ultra` can drop secondary facts; use `full` if you want 97% correctness there (131 tokens on Haiku 5.5, 138 on Sonnet 5.5 at 100%).

TLDR does not always save money. The `ultra` rules add about 458 input tokens to every request, so turn them off for work that is mostly tool calls. [Honest numbers](docs/HONEST-NUMBERS.md) has the costs, the weak spots, the 4-task agentic spike and the method.

## Other ways to install

| You want | Run |
|---|---|
| Only some agents | `npx --allow-git=root -y github:0p9b/TLDR -- --only claude,codex` |
| The Claude Code plugin | `/plugin marketplace add 0p9b/TLDR`, then `/plugin install tldr@tldr`, both inside Claude Code |
| Windows PowerShell | `irm https://raw.githubusercontent.com/0p9b/TLDR/main/install.ps1 \| iex` |
| Only the prompt, without Node | `install.sh`, described below |

`install.sh` copies one prompt to eight agent folders. **It replaces the rules file that is there, such as `~/.claude/CLAUDE.md`, and keeps a dated `.bak` copy beside it.**

```bash
curl -fsSL https://raw.githubusercontent.com/0p9b/TLDR/main/install.sh | bash -s --
```

Add `--with-hermes` to merge the prompt into `~/.hermes/SOUL.md` too.

The command above downloads the prompt from the pinned release. In this checkout, [`TLDR.md`](TLDR.md) is that prompt (1,262 bytes). You can also paste it into any agent's system prompt or rules file.

## Check, update, uninstall

```bash
npx --allow-git=root -y github:0p9b/TLDR -- status      # what is installed, and whether it is current
npx --allow-git=root -y github:0p9b/TLDR -- doctor      # run the installed hooks and plugins and check they print the rules
npx --allow-git=root -y github:0p9b/TLDR -- update      # get the latest version and reinstall
npx --allow-git=root -y github:0p9b/TLDR -- uninstall   # remove TLDR and keep your own text
```

If something goes wrong, start with [troubleshooting](docs/INSTALL.md#troubleshooting).

## Privacy

TLDR has no telemetry, no account and no server. The rules, the skill and the hooks make no network requests. The [security policy](.github/SECURITY.md) lists every request the installer makes.

## Documentation

The [documentation index](docs/README.md) lists every page. These are the main ones:

| Page | What it covers |
|---|---|
| [Install guide](docs/INSTALL.md) | Every agent, flag and path, the default level, and troubleshooting |
| [Windows fallback](docs/install-windows.md) | What to do when `install.ps1` fails |
| [Honest numbers](docs/HONEST-NUMBERS.md) | Measurements, costs and limits |
| [Evals](evals/README.md) | How to repeat the measurements |
| [Glossary](GLOSSARY.md) | The terms this project uses |
| [Contributing](.github/CONTRIBUTING.md) | How to change the rules or add an agent |
| [Changelog](CHANGELOG.md) | What changed in each release |

## Help and contributing

Ask questions in [Discussions](https://github.com/0p9b/TLDR/discussions) and report bugs in [Issues](https://github.com/0p9b/TLDR/issues). Report a security problem through a [private advisory](https://github.com/0p9b/TLDR/security/advisories/new).

## License

[MIT](LICENSE). Parts of the installer, hooks and evals come from other MIT projects. See [attribution](docs/legal/ATTRIBUTION.md) and [third-party notices](docs/legal/THIRD_PARTY_NOTICES.md).
