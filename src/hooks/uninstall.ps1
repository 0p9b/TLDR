# Removes TLDR's Claude Code hooks. The plugin, if there is one, stays.
#
#   pwsh src/hooks/uninstall.ps1
#   irm https://raw.githubusercontent.com/0p9b/TLDR/main/src/hooks/uninstall.ps1 | iex
#
# Kept so old links and commands still work; bin/install.js does the job.
$ErrorActionPreference = "Stop"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "tldr: Node.js 18 or newer is required: https://nodejs.org"
  exit 1
}

$Forward = @(@("--uninstall", "--hooks-only") + $args | Where-Object { $_ })

# $PSScriptRoot is null when the script is piped to iex.
if ($PSScriptRoot) {
  $Installer = Join-Path $PSScriptRoot "../../bin/install.js"
  if (Test-Path $Installer) {
    & node $Installer @Forward
    exit $LASTEXITCODE
  }
}

# No clone: a pinned version, never a moving branch. Same ref as PINNED_REF in
# bin/lib/manifest.js. A tarball, because npm 10 cannot run a commit hash from git;
# npm 12 needs the flag to fetch one.
$Ref = if ($env:TLDR_REF) { $env:TLDR_REF } else { "4a95bbb49daa6cee64a0fc17f55d66f253dcb0dd" }
& npx --allow-remote=root -y "https://codeload.github.com/0p9b/TLDR/tar.gz/$Ref" @Forward
exit $LASTEXITCODE
