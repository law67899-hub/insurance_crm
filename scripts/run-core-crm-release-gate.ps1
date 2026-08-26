[CmdletBinding()]
param(
    [switch]$Preview,
    [switch]$Run
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path

function Stop-ReleaseGate {
    param([string]$Code, [string]$Message)

    throw "RELEASE_GATE_${Code}: $Message"
}

if (-not $Preview -and -not $Run) {
    $Preview = $true
}

$vectorOverride = [string]$env:CRM_TEST_VECTOR_STATUS
if ($vectorOverride -eq 'unhealthy') {
    Stop-ReleaseGate 'VECTOR_UNHEALTHY' 'Vector test override is unhealthy; release gate is fail-closed.'
}

function New-CheckResult {
    param(
        [string]$Name,
        [string]$Command,
        [string]$Status,
        [string]$Summary
    )

    [ordered]@{
        name = $Name
        command = $Command
        status = $Status
        summary = $Summary
    }
}

function Invoke-ReadOnlyCheck {
    param(
        [string]$Name,
        [string]$Command,
        [string[]]$Arguments
    )

    $commandText = "$Command $($Arguments -join ' ')"
    $nativeErrorAction = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = @(& $Command @Arguments 2>&1)
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $nativeErrorAction
    }
    $summary = ($output | Select-Object -Last 8) -join "`n"
    if ($summary.Length -gt 1200) {
        $summary = $summary.Substring(0, 1200) + "`n[summary truncated]"
    }
    if ($exitCode -ne 0) {
        return New-CheckResult -Name $Name -Command $commandText -Status 'failed' -Summary $summary
    }
    return New-CheckResult -Name $Name -Command $commandText -Status 'passed' -Summary $summary
}

$localChecks = [ordered]@{}
$commands = @(
    [pscustomobject]@{ Name = 'unit'; Command = 'npm.cmd'; Arguments = @('test', '--', '--run') },
    [pscustomobject]@{ Name = 'type'; Command = 'npm.cmd'; Arguments = @('run', 'check') },
    [pscustomobject]@{ Name = 'schema'; Command = 'npm.cmd'; Arguments = @('run', 'schema:validate') },
    [pscustomobject]@{ Name = 'build'; Command = 'npm.cmd'; Arguments = @('run', 'build') },
    [pscustomobject]@{ Name = 'security'; Command = 'npm.cmd'; Arguments = @('run', 'security:test:local') }
)

if ($Preview) {
    foreach ($check in $commands) {
        $localChecks[$check.Name] = New-CheckResult -Name $check.Name -Command ("$($check.Command) $($check.Arguments -join ' ')") -Status 'not_run' -Summary 'Preview mode does not execute commands.'
    }
    $localChecks['vector'] = if ($vectorOverride -eq 'healthy') {
        New-CheckResult -Name 'vector' -Command 'scripts/check-vector-runtime.ps1' -Status 'passed' -Summary 'Synthetic test override: healthy.'
    } else {
        New-CheckResult -Name 'vector' -Command 'scripts/check-vector-runtime.ps1' -Status 'not_run' -Summary 'Preview mode does not execute commands.'
    }
} else {
    Push-Location $projectRoot
    try {
        foreach ($check in $commands) {
            $localChecks[$check.Name] = Invoke-ReadOnlyCheck -Name $check.Name -Command $check.Command -Arguments $check.Arguments
        }
        if ($vectorOverride -eq 'healthy') {
            $localChecks['vector'] = New-CheckResult -Name 'vector' -Command 'scripts/check-vector-runtime.ps1' -Status 'passed' -Summary 'Synthetic test override: healthy.'
        } else {
            $nativeErrorAction = $ErrorActionPreference
            $ErrorActionPreference = 'Continue'
            try {
                $vectorOutput = @(& powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File (Join-Path $projectRoot 'scripts\check-vector-runtime.ps1') -WarmupSeconds 2 -HealthTimeoutSeconds 30 -PollSeconds 3 2>&1)
                $vectorExit = $LASTEXITCODE
            } finally {
                $ErrorActionPreference = $nativeErrorAction
            }
            $vectorSummary = ($vectorOutput | Select-Object -Last 8) -join "`n"
            $localChecks['vector'] = New-CheckResult -Name 'vector' -Command 'scripts/check-vector-runtime.ps1' -Status (if ($vectorExit -eq 0) { 'passed' } else { 'failed' }) -Summary $vectorSummary
        }
    } finally {
        Pop-Location
    }
}

$localStatuses = @($localChecks.Values | ForEach-Object { $_.status })
$localPassed = $localStatuses.Count -gt 0 -and ($localStatuses | Where-Object { $_ -ne 'passed' }).Count -eq 0

$result = [ordered]@{
    generatedAtUtc = [DateTime]::UtcNow.ToString('o')
    mode = if ($Preview) { 'preview' } else { 'run' }
    local = [ordered]@{
        status = if ($localPassed) { 'passed' } else { 'not_ready' }
        checks = $localChecks
    }
    staging = [ordered]@{
        status = 'not_run'
        reason = 'Requires a separate, explicitly approved staging confirmation and authenticated synthetic smoke.'
    }
    deployment = 'not_authorized'
    realImport = 'not_authorized'
    readyForDeployment = $false
}

if ($Run -and -not $localPassed) {
    $resultJson = $result | ConvertTo-Json -Depth 10 -Compress
    Write-Output $resultJson
    Stop-ReleaseGate 'LOCAL_GATE_FAILED' 'One or more local checks did not pass.'
}

$result | ConvertTo-Json -Depth 10
