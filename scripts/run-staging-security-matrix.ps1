[CmdletBinding()]
param(
    [switch]$Preview,
    [switch]$ConfirmStaging
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$preflightPath = Join-Path $projectRoot "scripts\check-staging-supabase.ps1"
$evidencePath = Join-Path $projectRoot "docs\STAGING_SECURITY_EVIDENCE_20260804.md"
$script:RemoteExecutionStarted = $false
$testCases = @(
    [pscustomobject]@{ File = "0003_security_hardening_test.sql"; Marker = "SECURITY TEST MATRIX PASSED" },
    [pscustomobject]@{ File = "0004_organization_source_completeness_test.sql"; Marker = "ORGANIZATION SOURCE COMPLETENESS MATRIX PASSED" },
    [pscustomobject]@{ File = "0005_client_360_security_test.sql"; Marker = "CLIENT 360 SECURITY MATRIX PASSED" },
    [pscustomobject]@{ File = "0006_client_360_secure_write_rpc_test.sql"; Marker = "CLIENT 360 SECURE WRITE RPC MATRIX PASSED" },
    [pscustomobject]@{ File = "0007_advisor_security_hardening_test.sql"; Marker = "ADVISOR SECURITY HARDENING MATRIX PASSED" },
    [pscustomobject]@{ File = "0008_advisor_private_rpc_boundaries_test.sql"; Marker = "ADVISOR PRIVATE RPC BOUNDARIES MATRIX PASSED" },
    [pscustomobject]@{ File = "0009_client360_operational_test.sql"; Marker = "CLIENT 360 OPERATIONAL MATRIX PASSED" }
)

function Stop-StagingSecurity {
    param([string]$Message)

    if ($script:RemoteExecutionStarted) {
        Write-StagingEvidence -Status "FAILED" -Details @($Message)
    }
    Write-Error "STAGING SECURITY MATRIX FAILED: $Message"
    exit 1
}

function Write-StagingEvidence {
    param(
        [ValidateSet("PASSED", "FAILED")]
        [string]$Status,
        [string[]]$Details
    )

    $timestamp = (Get-Date).ToUniversalTime().ToString("o")
    $lines = @(
        "# Staging Security Evidence",
        "",
        "- Status: $Status",
        "- Environment: staging",
        "- Project reference: $($script:ProjectRef)",
        "- Generated at (UTC): $timestamp",
        "- Data mode: synthetic test rows only; each matrix ends with ROLLBACK",
        "- Notion: read-only; no Notion operation is invoked",
        "",
        "## Checks",
        ""
    )

    foreach ($detail in $Details) {
        $lines += "- $detail"
    }

    $parent = Split-Path -Parent $evidencePath
    if (-not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    Set-Content -LiteralPath $evidencePath -Value ($lines -join [Environment]::NewLine) -Encoding UTF8
}

function Get-StagingPreflight {
    if (-not (Test-Path -LiteralPath $preflightPath)) {
        Stop-StagingSecurity "Required staging preflight script is missing."
    }

    $output = & powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File $preflightPath 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) {
        Stop-StagingSecurity "Staging preflight failed; no remote SQL was executed."
    }

    try {
        return $output.Trim() | ConvertFrom-Json
    } catch {
        Stop-StagingSecurity "Staging preflight returned invalid status output."
    }
}

function Invoke-SupabaseCli {
    param([string[]]$Arguments)

    $npxCommand = Get-Command "npx.cmd" -ErrorAction SilentlyContinue
    if (-not $npxCommand) {
        Stop-StagingSecurity "npx.cmd is required to run the official Supabase CLI."
    }

    $nativeErrorAction = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & $npxCommand.Source @Arguments 2>&1
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $nativeErrorAction
    }

    return [pscustomobject]@{
        ExitCode = $exitCode
        Output = @($output)
    }
}

function Get-RedactedOutput {
    param([object[]]$Output)

    return @(
        foreach ($line in $Output) {
            $text = [string]$line
            if ($text -match '(?i)publishable|secret\s+\||secret key|anon key|service_role|sb_(publishable|secret)|jwt[_ -]?secret|access[_ -]?token|api key') {
                continue
            }
            $text
        }
    )
}

function Get-CliFailureSummary {
    param([object[]]$Output)

    $redacted = Get-RedactedOutput -Output $Output
    $diagnostics = @(
        $redacted |
            Where-Object {
                ([string]$_) -match '(?i)error|fatal|permission|denied|syntax|role|transaction|not supported|failed|invalid|not found|no such|cannot|refused'
            } |
            Select-Object -Last 12
    )
    if (-not $diagnostics.Count) {
        $diagnostics = @($redacted | Select-Object -Last 8)
    }

    $summary = ($diagnostics -join "`n")
    $summary = $summary -replace '(?i)postgres(?:ql)?://[^\s]+', 'postgresql://[redacted]'
    if ($summary.Length -gt 1600) {
        $summary = $summary.Substring(0, 1600) + "`n[diagnostics truncated]"
    }
    if ([string]::IsNullOrWhiteSpace($summary)) {
        return "(Supabase CLI returned no diagnostic text; rerun with --debug if this persists.)"
    }
    return $summary
}

if ($Preview -and $ConfirmStaging) {
    Stop-StagingSecurity "Choose either -Preview or -ConfirmStaging, not both."
}

if (-not $Preview -and -not $ConfirmStaging) {
    Stop-StagingSecurity "No remote action is allowed without -Preview or the explicit -ConfirmStaging switch."
}

$preflight = Get-StagingPreflight
if ($preflight.environment -ne "staging" -or $preflight.provider -ne "supabase") {
    Stop-StagingSecurity "Staging preflight did not confirm the staging Supabase provider."
}

$script:ProjectRef = [string]$preflight.projectRef

$migrationCommand = "npx.cmd --yes supabase@latest db push --linked --dry-run"
$testCommands = @(
    foreach ($testCase in $testCases) {
        "npx.cmd --yes supabase@latest db query --linked --file supabase/tests/$($testCase.File)"
    }
)

if ($Preview) {
    [ordered]@{
        environment = $preflight.environment
        projectRef = $preflight.projectRef
        urlHost = $preflight.urlHost
        migrationCheck = $migrationCommand
        tests = @($testCases | ForEach-Object { $_.File })
        commands = $testCommands
        mutating = $false
        testTransport = "Supabase db query --linked; SQL uses session-local pg_temp helpers and explicit ROLLBACK"
        nextAction = "Review the staging project identity, then rerun with -ConfirmStaging."
    } | ConvertTo-Json -Compress
    exit 0
}

$script:RemoteExecutionStarted = $true
Push-Location $projectRoot
try {
    $migrationResult = Invoke-SupabaseCli -Arguments @(
        "--yes", "supabase@latest", "db", "push", "--linked", "--dry-run"
    )
    $migrationOutput = Get-RedactedOutput -Output $migrationResult.Output
    if ($migrationResult.ExitCode -ne 0 -or ($migrationOutput -join "`n") -notmatch "Remote database is up to date") {
        Stop-StagingSecurity "Migration readback did not confirm that the linked staging database is up to date."
    }

    $details = @(
        "Migration dry-run: remote database is up to date",
        "SQL transport: db query --linked",
        "Synthetic identities: owner, advisor, read_only, ai_service"
    )

    foreach ($testCase in $testCases) {
        $testPath = Join-Path $projectRoot "supabase\tests\$($testCase.File)"
        if (-not (Test-Path -LiteralPath $testPath)) {
            Stop-StagingSecurity "Test file not found: $($testCase.File)"
        }

        Write-Output "Running staging security matrix: $($testCase.File)"
        $result = Invoke-SupabaseCli -Arguments @(
            "--yes", "supabase@latest", "db", "query", "--linked", "--file", $testPath
        )
        $redacted = Get-RedactedOutput -Output $result.Output
        $joined = $redacted -join "`n"
        if ($result.ExitCode -ne 0) {
            $diagnostics = Get-CliFailureSummary -Output $result.Output
            Stop-StagingSecurity "$($testCase.File) returned exit code $($result.ExitCode). CLI diagnostics:`n$diagnostics"
        }
        if ($joined -notmatch [regex]::Escape($testCase.Marker)) {
            Stop-StagingSecurity "$($testCase.File) completed without its PASS marker."
        }

        $details += "$($testCase.File): PASS"
        Write-Output $testCase.Marker
    }

    Write-StagingEvidence -Status "PASSED" -Details $details
    Write-Output "STAGING SECURITY MATRIX PASSED: $($preflight.projectRef)"
} finally {
    Pop-Location
}

exit 0
