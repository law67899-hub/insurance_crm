$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$scriptPath = Join-Path $projectRoot "scripts\run-staging-adapter-smoke.ps1"
$scriptText = Get-Content -Raw -LiteralPath $scriptPath

if ($scriptText -match "/auth/v1/signup") {
    throw "STAGING ADAPTER SMOKE TEST FAILED: anonymous signup must not be used after anonymous sign-ins are disabled."
}
if ($scriptText -notmatch "SUPABASE_AUTH_JWT is required") {
    throw "STAGING ADAPTER SMOKE TEST FAILED: authenticated staging JWT gate is missing."
}
if ($scriptText -notmatch "pre-authenticated synthetic staging Auth identity") {
    throw "STAGING ADAPTER SMOKE TEST FAILED: authenticated staging identity message is missing."
}
if ($scriptText -notmatch "New-SyntheticHousehold") {
    throw "STAGING ADAPTER SMOKE TEST FAILED: synthetic household bootstrap is missing."
}
if ($scriptText -notmatch "households\.list") {
    throw "STAGING ADAPTER SMOKE TEST FAILED: authenticated household tree route check is missing."
}

Write-Output "STAGING ADAPTER AUTH BOUNDARY TESTS PASSED"
