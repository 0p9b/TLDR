# Windows fallback

Use this page when `irm https://raw.githubusercontent.com/0p9b/TLDR/main/install.ps1 | iex` fails. Try the steps in order.

## 1. Allow the script to run

If PowerShell says that running scripts is disabled, run this and try the install again. It turns off script checks for the current window only.

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

## 2. Run the installer from a clone

You need [Git](https://git-scm.com) and [Node](https://nodejs.org) 18 or newer.

```powershell
git clone https://github.com/0p9b/TLDR.git
cd TLDR
node bin/install.js
```

Check the result with `node bin/install.js status`.

## 3. Copy the skill by hand

This gives Claude Code the `/tldr` skill without hooks, so type `/tldr` once in each chat. Run it in the clone:

```powershell
$ClaudeDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" }
$SkillDir = Join-Path $ClaudeDir "skills\tldr"
New-Item -ItemType Directory -Path $SkillDir -Force | Out-Null
Copy-Item ".\skills\tldr\SKILL.md" $SkillDir -Force
```

Start a new chat and type `/tldr`.

## If `npx skills` cannot create symlinks

Add `--copy`:

```powershell
npx skills add 0p9b/TLDR --copy
```

## If nothing works

Paste [`TLDR.md`](../TLDR.md) into your agent's system prompt or rules file, then [open an issue](https://github.com/0p9b/TLDR/issues/new/choose) with the error.
