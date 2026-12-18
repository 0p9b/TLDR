# Installs TLDR's Claude Code hooks, without the plugin.
#
#   pwsh src/hooks/tldr-install.ps1 [--force]
#   irm https://raw.githubusercontent.com/0p9b/TLDR/main/src/hooks/tldr-install.ps1 | iex
#
# Kept so old links and commands still work; bin/install.js does the job.
$ErrorActionPreference = "Stop"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "tldr: Node.js 18 or newer is required: https://nodejs.org"
  exit 1
}

$Forward = @(@("--hooks-only") + $args | Where-Object { $_ })
# The badge is opt-in, as before: TLDR_STATUSLINE=1.
if ($env:TLDR_STATUSLINE -eq "1") { $Forward += "--with-statusline" }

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
$Ref = if ($env:TLDR_REF) { $env:TLDR_REF } else { "3d589e53d030f8d6e55a5cb70c1c7647eee60bf4" }
& npx --allow-remote=root -y "https://codeload.github.com/0p9b/TLDR/tar.gz/$Ref" @Forward
exit $LASTEXITCODE
