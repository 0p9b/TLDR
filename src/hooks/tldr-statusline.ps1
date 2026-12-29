$ClaudeDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" }
$Flag = Join-Path $ClaudeDir ".tldr-active"

# Claude Code pipes in JSON that names the chat. Each chat has its own level in
# .tldr-sessions/ ("off" included); .tldr-active is the last one used anywhere.
# Keep the id pattern and the hashing the same as in tldr-session.js.
try {
    if ([Console]::IsInputRedirected) {
        $Read = [Console]::In.ReadToEndAsync()
        if ($Read.Wait(1000) -and $Read.Result -match '"session_id"\s*:\s*"([^"]*)"') {
            $Sid = $Matches[1]
            if ($Sid -match '^[A-Za-z0-9_-]{1,64}$') {
                $Name = $Sid
            } else {
                $Sha = [System.Security.Cryptography.SHA256]::Create()
                $Bytes = $Sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($Sid))
                $Name = (($Bytes | ForEach-Object { $_.ToString('x2') }) -join '')
            }
            if ($Name) {
                $Own = Join-Path (Join-Path $ClaudeDir ".tldr-sessions") $Name
                if (Test-Path -LiteralPath $Own -PathType Leaf) { $Flag = $Own }
            }
        }
    }
} catch { }

if (-not (Test-Path $Flag)) { exit 0 }

# Refuse reparse points (symlinks / junctions) and oversized files. Without
# this, a local attacker could point the flag at a secret file and have the
# statusline render its bytes (including ANSI escape sequences) to the terminal
# every keystroke.
try {
    $Item = Get-Item -LiteralPath $Flag -Force -ErrorAction Stop
    if ($Item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) { exit 0 }
    if ($Item.Length -gt 64) { exit 0 }
} catch {
    exit 0
}

$Mode = ""
try {
    $Raw = Get-Content -LiteralPath $Flag -TotalCount 1 -ErrorAction Stop
    if ($null -ne $Raw) { $Mode = ([string]$Raw).Trim() }
} catch {
    exit 0
}

# Strip anything outside [a-z0-9-] — blocks terminal-escape and OSC hyperlink
# injection via the flag contents. Then whitelist-validate; "off" shows nothing.
$Mode = $Mode.ToLowerInvariant()
$Mode = ($Mode -replace '[^a-z0-9-]', '')

$Valid = @('lite','full','ultra')
if (-not ($Valid -contains $Mode)) { exit 0 }

$Esc = [char]27
if ($Mode -eq "full") {
    [Console]::Write("${Esc}[38;5;172m[TLDR]${Esc}[0m")
} else {
    $Suffix = $Mode.ToUpperInvariant()
    [Console]::Write("${Esc}[38;5;172m[TLDR:$Suffix]${Esc}[0m")
}

