[CmdletBinding()]
param(
    [switch]$Preview,
    [switch]$ConfirmStaging
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$preflightPath = Join-Path $projectRoot "scripts\check-staging-supabase.ps1"
$cliHelperPath = Join-Path $projectRoot "scripts\Invoke-SupabaseCli.ps1"

function Stop-StagingMigration {
    param([string]$Message)

    Write-Error "STAGING MIGRATION FAILED: $Message"
    exit 1
}

if ($Preview -and $ConfirmStaging) {
    Stop-StagingMigration "Choose either -Preview or -ConfirmStaging, not both."
}

if (-not $Preview -and -not $ConfirmStaging) {
    Stop-StagingMigration "No remote action is allowed without -Preview or the explicit -ConfirmStaging switch."
}

if (-not (Test-Path -LiteralPath $preflightPath)) {
    Stop-StagingMigration "Required staging preflight script is missing."
}

if (-not (Test-Path -LiteralPath $cliHelperPath)) {
    Stop-StagingMigration "Required Supabase CLI helper is missing."
}

. $cliHelperPath

$preflightOutput = & powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File $preflightPath 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) {
    Stop-StagingMigration "Staging preflight failed; no remote migration command was called."
}

try {
    $preflight = $preflightOutput.Trim() | ConvertFrom-Json
} catch {
    Stop-StagingMigration "Staging preflight returned invalid status output."
}

if ($preflight.environment -ne "staging" -or $preflight.provider -ne "supabase") {
    Stop-StagingMigration "Staging preflight did not confirm the staging Supabase provider."
}

$supabaseArguments = @("db", "push", "--linked", "--yes")
$cliCommand = "npx.cmd --yes supabase@2.115.0 --dns-resolver https " + ($supabaseArguments -join " ")

if ($Preview) {
    [ordered]@{
        environment = $preflight.environment
        projectRef = $preflight.projectRef
        urlHost = $preflight.urlHost
        command = $cliCommand
        mutating = $false
        nextAction = "Review the project identity, then rerun with -ConfirmStaging to apply migrations."
    } | ConvertTo-Json -Compress
    exit 0
}

$cliResult = Invoke-SupabaseCli `
    -Arguments $supabaseArguments `
    -ProjectRoot $projectRoot `
    -ProjectRef ([string]$preflight.projectRef)
$cliOutput = @($cliResult.Output)
$cliExitCode = $cliResult.ExitCode

foreach ($line in $cliOutput) {
    $text = [string]$line
    if ($text -match '(?i)publishable|secret\s+\||secret key|anon key|service_role|sb_(publishable|secret)|jwt[_ -]?secret|access[_ -]?token|api key') {
        continue
    }

    Write-Output $line
}

if ($cliExitCode -ne 0) {
    Stop-StagingMigration "Supabase CLI db push --linked failed with exit code $cliExitCode."
}

Write-Output "STAGING MIGRATIONS APPLIED: $($preflight.projectRef)"
Write-Output "SUPABASE CLI TRANSPORT: $($cliResult.Transport)"
exit 0
