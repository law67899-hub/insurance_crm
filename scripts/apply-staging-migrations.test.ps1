$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$scriptPath = Join-Path $projectRoot "scripts\apply-staging-migrations.ps1"
$variableNames = @(
    "CRM_ENV",
    "CRM_DATA_PROVIDER",
    "SUPABASE_PROJECT_REF",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_ACCESS_TOKEN",
    "CRM_FIELD_ENCRYPTION_KEY"
)

function Invoke-MigrationCase {
    param([hashtable]$Values, [string]$Arguments)

    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = (Get-Command powershell.exe).Source
    $startInfo.Arguments = "-NoLogo -NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`" $Arguments"
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true

    foreach ($name in $variableNames) {
        $value = if ($Values.ContainsKey($name)) { [string]$Values[$name] } else { "" }
        $startInfo.EnvironmentVariables[$name] = $value
    }

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $startInfo
    [void]$process.Start()
    $stdout = $process.StandardOutput.ReadToEnd()
    $stderr = $process.StandardError.ReadToEnd()
    $process.WaitForExit()

    return [pscustomobject]@{
        ExitCode = $process.ExitCode
        Output = "$stdout`n$stderr"
        Json = $stdout.Trim()
    }
}

function Assert-Condition {
    param([bool]$Condition, [string]$Message)

    if (-not $Condition) {
        throw "STAGING MIGRATION TEST FAILED: $Message"
    }
}

$validValues = @{
    CRM_ENV = "staging"
    CRM_DATA_PROVIDER = "supabase"
    SUPABASE_PROJECT_REF = "staging-project"
    SUPABASE_URL = "https://staging-project.supabase.co"
    SUPABASE_ANON_KEY = "TEST_ANON_KEY"
    SUPABASE_ACCESS_TOKEN = "TEST_ACCESS_TOKEN"
    CRM_FIELD_ENCRYPTION_KEY = ("ab" * 32)
}

$withoutConfirmation = Invoke-MigrationCase -Values $validValues -Arguments ""
Assert-Condition ($withoutConfirmation.ExitCode -ne 0) "migration must require an explicit action flag"
Assert-Condition ($withoutConfirmation.Output -match "-Preview|-ConfirmStaging") "missing action flag must be explained"

$productionValues = $validValues.Clone()
$productionValues.CRM_ENV = "production"
$production = Invoke-MigrationCase -Values $productionValues -Arguments "-Preview"
Assert-Condition ($production.ExitCode -ne 0) "production must fail before any migration command"

$preview = Invoke-MigrationCase -Values $validValues -Arguments "-Preview"
Assert-Condition ($preview.ExitCode -eq 0) "staging preview must pass"
Assert-Condition ($preview.Json -match '"mutating":false') "preview must be explicitly non-mutating"
Assert-Condition ($preview.Json -match "db push.*--linked") "preview must contain only the linked migration command"
Assert-Condition ($preview.Json -notmatch "db reset|seed|import|notion") "preview must not include reset, seed, import, or Notion operations"
Assert-Condition ($preview.Json -notmatch "TEST_ACCESS_TOKEN|TEST_ANON_KEY|abababab") "preview must not leak secret sentinel values"

$bothFlags = Invoke-MigrationCase -Values $validValues -Arguments "-Preview -ConfirmStaging"
Assert-Condition ($bothFlags.ExitCode -ne 0) "preview and confirmation cannot be combined"

Write-Output "STAGING MIGRATION GATE TESTS PASSED"
