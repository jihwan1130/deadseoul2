# Run in your own PowerShell session if the agent's Git/network sandbox blocks publishing.
param([string]$CommitMessage = 'Fix animation scale and add elevated jump interactions')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Invoke-ProjectGit {
    param([Parameter(ValueFromRemainingArguments = $true)][string[]]$GitArguments)
    & git @GitArguments
    if ($LASTEXITCODE -ne 0) { throw "git $($GitArguments -join ' ') failed; no force push was attempted." }
}

if (-not (Test-Path -LiteralPath '.git')) { Invoke-ProjectGit init }
$expectedRemote = 'https://github.com/jihwan1130/deadseoul2.git'
$currentRemote = & git remote get-url origin 2>$null
if ($LASTEXITCODE -ne 0) {
    Invoke-ProjectGit remote add origin $expectedRemote
} elseif ($currentRemote.TrimEnd('/') -notin @($expectedRemote, $expectedRemote.Substring(0, $expectedRemote.Length - 4))) {
    throw 'origin points to another repository. It was not changed.'
}

# Fetch first so an existing remote history is retained, rather than overwritten.
Invoke-ProjectGit fetch origin
& git rev-parse --verify HEAD 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    & git show-ref --verify --quiet refs/remotes/origin/main
    if ($LASTEXITCODE -eq 0) {
        Invoke-ProjectGit reset --mixed origin/main
    } else {
        & git show-ref --verify --quiet refs/remotes/origin/master
        if ($LASTEXITCODE -eq 0) { Invoke-ProjectGit reset --mixed origin/master }
    }
    Invoke-ProjectGit branch -M main
}

$projectFiles = @('.gitignore', '.gitattributes', 'index.html', 'style.css', 'game.js', 'pixel-grid.js', 'world-physics.js', 'package.json', 'README.md', 'ART_DIRECTION.md', 'start-game.cmd', 'commit-and-push.ps1', 'assets', 'tools', 'output/art-drafts', 'output/sprites-v04')
$projectFiles = @($projectFiles | Where-Object { Test-Path -LiteralPath $_ })
Invoke-ProjectGit add -- @projectFiles
& git diff --cached --quiet
$stagedStatus = $LASTEXITCODE
if ($stagedStatus -eq 1) {
    Invoke-ProjectGit commit -m $CommitMessage
} elseif ($stagedStatus -ne 0) {
    throw 'Could not inspect staged changes.'
}
Invoke-ProjectGit push -u origin HEAD:main
Write-Output 'Committed and pushed to https://github.com/jihwan1130/deadseoul2'
