#!/usr/bin/env python3
from __future__ import annotations

from pathlib import Path
import json
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
README = ROOT / "README.md"
AGENT_LOCATIONS = ROOT / "data" / "agent-locations.md"
TLDR = ROOT / "TLDR.md"
COMMAND = ROOT / "commands" / "tldr.md"
INSTALL = ROOT / "install.sh"
CITATION = ROOT / ".github" / "CITATION.cff"
OLD_CITATION = ROOT / "data" / "citations.cff"
IDEA_TEMPLATE = ROOT / ".github" / "ISSUE_TEMPLATE" / "idea.yml"
LEGACY_IDEA_TEMPLATE = ROOT / ".github" / "ISSUE_TEMPLATE" / "idea.md"


def fail(msg: str) -> None:
    print(f"FAIL: {msg}")
    sys.exit(1)


def expect_contains(text: str, needle: str, label: str) -> None:
    if needle not in text:
        fail(f"{label} missing: {needle}")


readme = README.read_text(encoding="utf-8")
agent_locations = AGENT_LOCATIONS.read_text(encoding="utf-8")
prompt = TLDR.read_text(encoding="utf-8")
citation = CITATION.read_text(encoding="utf-8")
idea_template = IDEA_TEMPLATE.read_text(encoding="utf-8")

# Every shipped copy of the rules is generated from src/hooks/tldr-ruleset.js.
drift = subprocess.run(
    ["node", str(ROOT / "scripts" / "build-rules.js"), "--check"], capture_output=True, text=True
)
if drift.returncode != 0:
    fail(f"generated rules are out of date\n{drift.stdout}{drift.stderr}")

# The safety rule must ship in every form and level: without it, "fewest words"
# silently cuts warnings about data loss and security.
forms = json.loads(subprocess.run(
    ["node", "-e", """
const { render, reminder, LEVELS } = require('./src/hooks/tldr-ruleset');
const forms = ['rules', 'block', 'prompt', 'skill', 'bootstrap', 'command', 'command-toml'];
const out = {};
for (const form of forms) for (const level of LEVELS) out[form + ' ' + level] = render({ form, level });
for (const level of LEVELS) out['reminder ' + level] = reminder(level);
console.log(JSON.stringify(out));
"""], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
for name, text in forms.items():
    if name.startswith("reminder "):
        expect_contains(text, "Keep 1-sentence safety warnings.", name)
    else:
        expect_contains(text, "Never omit a warning for a destructive, irreversible or security-sensitive action; state it in one short sentence.", name)

# install.sh and the docs find an installed copy by this heading.
expect_contains(prompt, "## Prime directive", "TLDR.md")

# README must document install and defaults.
expect_contains(readme, "install.sh | bash -s --", "README one-line install")
expect_contains(readme, "--with-hermes", "README one-line install")
expected_size_text = f"[`TLDR.md`](TLDR.md) is that prompt ({TLDR.stat().st_size:,} bytes)."
expect_contains(readme, expected_size_text, "README prompt size")

# One-line install docs in agent-locations.
expect_contains(agent_locations, "install.sh | bash -s --", "agent-locations one-line install")
expect_contains(agent_locations, "--with-hermes", "agent-locations one-line install")

# Hermes row must point to SOUL.md and verification command must be marker-based.
hermes_row = next(
    (line for line in agent_locations.splitlines() if re.search(r"\|\s*8\s*\|\s*hermes\b", line)),
    None,
)
if hermes_row is None:
    fail("Hermes row missing from data/agent-locations.md")
if "~/.hermes/SOUL.md" not in hermes_row:
    fail("Hermes row does not point to ~/.hermes/SOUL.md")
if "MEMORY.md" in hermes_row:
    fail("Hermes row still points to MEMORY.md")

expect_contains(
    agent_locations,
    'grep -q "^## Prime directive" ~/.hermes/SOUL.md',
    "Hermes verification command",
)

if not INSTALL.exists():
    fail("install.sh missing from repo root")

# Agent count must match the PROVIDERS registry in bin/lib/providers.js wherever
# docs state it (install.sh usage text, CLAUDE.md provider list).
providers_js = (ROOT / "bin" / "lib" / "providers.js").read_text(encoding="utf-8")
provider_count = len(re.findall(r"\{ id: '", providers_js))
install_sh = INSTALL.read_text(encoding="utf-8")
claude_md = (ROOT / "CLAUDE.md").read_text(encoding="utf-8")
expect_contains(install_sh, f"all {provider_count} supported agents", "install.sh agent count")
expect_contains(claude_md, f"({provider_count} total", "CLAUDE.md agent count")
expect_contains(readme, f"badge/agents-{provider_count}-", "README agent badge")
expect_contains((ROOT / "docs" / "index.html").read_text(encoding="utf-8"), f"for {provider_count} coding agents", "website agent count")
expect_contains((ROOT / "package.json").read_text(encoding="utf-8"), f"{provider_count} AI coding agents", "package.json agent count")

# The install guide names every agent by its id.
install_guide = (ROOT / "docs" / "INSTALL.md").read_text(encoding="utf-8")
expect_contains(install_guide, f"TLDR supports {provider_count} agents", "docs/INSTALL.md agent count")
for provider_id in re.findall(r"\{ id: '([^']+)'", providers_js):
    if f"| `{provider_id}` |" not in install_guide and f"`--only {provider_id}`" not in install_guide:
        fail(f"docs/INSTALL.md does not list the agent: {provider_id}")

if not COMMAND.exists():
    fail("commands/tldr.md missing from repo root")

if OLD_CITATION.exists():
    fail("data/citations.cff should be .github/CITATION.cff for citation tooling")

expect_contains(citation, 'url: "https://github.com/0p9b/TLDR"', ".github/CITATION.cff repository URL")
expect_contains(citation, 'repository-code: "https://github.com/0p9b/TLDR"', ".github/CITATION.cff repository URL")
if "https://github.com/0p9b/TLDR.md" in citation:
    fail(".github/CITATION.cff still references non-existent 0p9b/TLDR.md repository")

if LEGACY_IDEA_TEMPLATE.exists():
    fail("legacy .github/ISSUE_TEMPLATE/idea.md should stay removed; use idea.yml")
if not IDEA_TEMPLATE.exists():
    fail(".github/ISSUE_TEMPLATE/idea.yml missing")

if "BENCHMARKS.md" in idea_template:
    fail(".github/ISSUE_TEMPLATE/idea.yml references non-existent BENCHMARKS.md")

print("OK: docs and prompt metadata are in sync")
