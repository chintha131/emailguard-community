$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'package.json'))) { throw 'Run this script from the extracted EmailGuard project folder.' }
Push-Location $PSScriptRoot
try {
    npm.cmd run check
    if ($LASTEXITCODE -ne 0) { throw 'JavaScript syntax check failed.' }
    npm.cmd run self-test
    if ($LASTEXITCODE -ne 0) { throw 'EmailGuard self-test failed.' }
    Write-Host 'EMAILGUARD V31.2030.6 validation passed.'
} finally { Pop-Location }

