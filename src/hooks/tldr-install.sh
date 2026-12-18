#!/usr/bin/env bash
# Installs TLDR's Claude Code hooks, without the plugin.
#
#   bash src/hooks/tldr-install.sh [--force]
#   curl -fsSL https://raw.githubusercontent.com/0p9b/TLDR/main/src/hooks/tldr-install.sh | bash
#
# Kept so old links and commands still work; bin/install.js does the job.
set -euo pipefail

if ! command -v node >/dev/null 2>&1; then
  echo "tldr: Node.js 18 or newer is required: https://nodejs.org" >&2
  exit 1
fi

# The badge is opt-in, as before: TLDR_STATUSLINE=1.
if [ "${TLDR_STATUSLINE:-}" = 1 ]; then set -- --with-statusline "$@"; fi

# Only a real file says where the clone is. Piped, BASH_SOURCE is empty, and
# the current folder is not to be trusted.
if [ -f "${BASH_SOURCE[0]:-}" ]; then
  root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." >/dev/null 2>&1 && pwd)"
  if [ -f "$root/bin/install.js" ]; then
    exec node "$root/bin/install.js" --hooks-only "$@"
  fi
fi

# No clone: a pinned version, never a moving branch. Same ref as PINNED_REF in
# bin/lib/manifest.js. A tarball, because npm 10 cannot run a commit hash from git;
# npm 12 needs the flag to fetch one.
exec npx --allow-remote=root -y "https://codeload.github.com/0p9b/TLDR/tar.gz/${TLDR_REF:-3d589e53d030f8d6e55a5cb70c1c7647eee60bf4}" --hooks-only "$@"
