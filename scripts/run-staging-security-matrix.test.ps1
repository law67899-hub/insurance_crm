$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$scriptPath = Join-Path $projectRoot "scripts\run-staging-security-matrix.ps1"
$variableNames = @(
    "CRM_ENV",
    "CRM_DATA_PROVIDER",
    "SUPABASE_PROJECT_REF",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_ACCESS_TOKEN",
    "CRM_FIELD_ENCRYPTION_KEY"
)

function Invoke-SecurityCase {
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
        throw "STAGING SECURITY RUNNER TEST FAILED: $Message"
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

$withoutConfirmation = Invoke-SecurityCase -Values $validValues -Arguments ""
Assert-Condition ($withoutConfirmation.ExitCode -ne 0) "runner must require an explicit action flag"
Assert-Condition ($withoutConfirmation.Output -match "-Preview|-ConfirmStaging") "missing action flag must be explained"

$productionValues = $validValues.Clone()
$productionValues.CRM_ENV = "production"
$production = Invoke-SecurityCase -Values $productionValues -Arguments "-Preview"
Assert-Condition ($production.ExitCode -ne 0) "production must fail before any remote action"

$preview = Invoke-SecurityCase -Values $validValues -Arguments "-Preview"
Assert-Condition ($preview.ExitCode -eq 0) "staging preview must pass"
Assert-Condition ($preview.Json -match '"mutating":false') "preview must be explicitly non-mutating"
Assert-Condition ($preview.Json -match "db query.*--linked") "preview must use the linked query transport"
Assert-Condition ($preview.Json -match "pg_temp") "preview must identify session-local test helpers"
Assert-Condition ($preview.Json -match "0007_advisor_security_hardening_test.sql") "preview must include the Advisor hardening regression test"
Assert-Condition ($preview.Json -match "0008_advisor_private_rpc_boundaries_test.sql") "preview must include the private RPC boundary regression test"
Assert-Condition ($preview.Json -match "0009_client360_operational_test.sql") "preview must include the Client 360 operational regression test"
Assert-Condition ($preview.Json -match "0010_message_library_security_test.sql") "preview must include the message library security regression test"
Assert-Condition ($preview.Json -notmatch "db reset|seed|import|notion") "preview must not include reset, seed, import, or Notion operations"
Assert-Condition ($preview.Json -notmatch "TEST_ACCESS_TOKEN|TEST_ANON_KEY|abababab") "preview must not leak secret sentinel values"

$bothFlags = Invoke-SecurityCase -Values $validValues -Arguments "-Preview -ConfirmStaging"
Assert-Condition ($bothFlags.ExitCode -ne 0) "preview and confirmation cannot be combined"

Write-Output "STAGING SECURITY RUNNER TESTS PASSED"
