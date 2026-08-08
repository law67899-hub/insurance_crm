$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$scriptPath = Join-Path $projectRoot "scripts\check-staging-supabase.ps1"
$variableNames = @(
    "CRM_ENV",
    "CRM_DATA_PROVIDER",
    "SUPABASE_PROJECT_REF",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_ACCESS_TOKEN",
    "CRM_FIELD_ENCRYPTION_KEY"
)

function Invoke-PreflightCase {
    param([hashtable]$Values)

    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = (Get-Command powershell.exe).Source
    $startInfo.Arguments = "-NoLogo -NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`""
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
        throw "STAGING PREFLIGHT TEST FAILED: $Message"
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

$missingValues = $validValues.Clone()
$missingValues.Remove("CRM_ENV")
$missingEnvironment = Invoke-PreflightCase -Values $missingValues
Assert-Condition ($missingEnvironment.ExitCode -ne 0) "missing CRM_ENV must fail closed"
Assert-Condition ($missingEnvironment.Output -match "CRM_ENV=staging") "missing CRM_ENV error must explain the staging gate"

$productionValues = $validValues.Clone()
$productionValues.CRM_ENV = "production"
$production = Invoke-PreflightCase -Values $productionValues
Assert-Condition ($production.ExitCode -ne 0) "production must never pass the staging preflight"
Assert-Condition ($production.Output -notmatch "supabase cli|db push|db reset") "preflight must not invoke a Supabase mutation command"

$valid = Invoke-PreflightCase -Values $validValues
Assert-Condition ($valid.ExitCode -eq 0) "complete staging values must pass"
Assert-Condition ($valid.Json -notmatch "TEST_ACCESS_TOKEN|TEST_ANON_KEY|abababab") "secret sentinel values must not be printed"
$parsed = $valid.Json | ConvertFrom-Json
Assert-Condition ($parsed.environment -eq "staging") "output must identify staging"
Assert-Condition ($parsed.provider -eq "supabase") "output must identify supabase provider"
Assert-Condition ($parsed.projectRef -eq "staging-project") "output must include only the project reference"
Assert-Condition ($parsed.urlHost -eq "staging-project.supabase.co") "output must include only the URL host"
Assert-Condition ($parsed.secretPresence.supabaseAccessToken -eq $true) "output must report presence, not the token"

$invalidKeyValues = $validValues.Clone()
$invalidKeyValues.CRM_FIELD_ENCRYPTION_KEY = "not-a-key"
$invalidKey = Invoke-PreflightCase -Values $invalidKeyValues
Assert-Condition ($invalidKey.ExitCode -ne 0) "invalid encryption key must fail closed"

Write-Output "STAGING PREFLIGHT TESTS PASSED"
