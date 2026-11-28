[CmdletBinding()]
param([switch]$SkipChecks)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host '=== NEON DISTRICT development resume ==='
Write-Host ("Local:  " + (git rev-parse --short HEAD))
Write-Host ("Branch: " + (git branch --show-current))
git status --short

if ((git branch --show-current) -ne 'main') {
    throw 'Expected branch main. Do not switch branches automatically.'
}

git fetch origin main
if ($LASTEXITCODE -ne 0) { throw 'git fetch failed.' }

$status = @(git status --porcelain)
if ($status.Count -eq 0) {
    git merge --ff-only origin/main
    if ($LASTEXITCODE -ne 0) { throw 'Fast-forward failed; inspect branch history manually.' }
} else {
    Write-Warning 'Working tree contains local changes. No merge was attempted, to avoid overwriting work.'
    Write-Host 'Review git status and commit or stash changes before updating.'
}

Write-Host ("HEAD:   " + (git rev-parse --short HEAD))
Write-Host ("Remote: " + (git rev-parse --short origin/main))
if (-not $SkipChecks) {
    node --check .\src\main.js
    if ($LASTEXITCODE -ne 0) { throw 'JavaScript syntax check failed.' }
    node .\tools\validate-assets.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Imported asset pipeline validation failed.' }
}
Write-Host 'Resume checks complete.'
