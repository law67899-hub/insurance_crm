[CmdletBinding()]
param(
  [string]$VectorContainer = 'supabase_vector_insurance-crm-local',
  [string]$AnalyticsContainer = 'supabase_analytics_insurance-crm-local',
  [int]$WarmupSeconds = 10,
  [int]$HealthTimeoutSeconds = 90,
  [int]$PollSeconds = 5
)

$ErrorActionPreference = 'Stop'
$dockerCommand = Get-Command docker.exe -ErrorAction SilentlyContinue
$docker = if ($dockerCommand) { $dockerCommand.Source } else { 'C:\Program Files\Docker\Docker\resources\bin\docker.exe' }
if (-not (Test-Path -LiteralPath $docker)) { throw "Docker CLI not found: $docker" }

Start-Sleep -Seconds $WarmupSeconds

$deadline = (Get-Date).AddSeconds($HealthTimeoutSeconds)
$vectorState = ''
$analyticsHealth = ''
$vectorInspectExitCode = 1
$analyticsInspectExitCode = 1

do {
  $vectorState = (& $docker inspect --format '{{.State.Status}}|{{.State.Health.Status}}|{{.RestartCount}}' $VectorContainer 2>$null).Trim()
  $vectorInspectExitCode = $LASTEXITCODE
  $vectorParts = if ($vectorState) { $vectorState -split '\|' } else { @() }

  $analyticsHealth = (& $docker inspect --format '{{.State.Health.Status}}' $AnalyticsContainer 2>$null).Trim()
  $analyticsInspectExitCode = $LASTEXITCODE

  $vectorReady = $vectorInspectExitCode -eq 0 -and $vectorParts.Count -ge 3 -and
    $vectorParts[0] -eq 'running' -and $vectorParts[1] -eq 'healthy'
  $analyticsReady = $analyticsInspectExitCode -eq 0 -and $analyticsHealth -eq 'healthy'

  if ($vectorReady -and $analyticsReady) { break }
  if ((Get-Date) -ge $deadline) {
    if ($vectorInspectExitCode -ne 0) { throw "Vector container not found: $VectorContainer" }
    if (-not $vectorReady) {
      if ($vectorParts.Count -ge 2 -and ($vectorParts[0] -eq 'restarting' -or $vectorParts[1] -eq 'unhealthy')) {
        throw "Vector is not ready: $vectorState. If its logs report Docker log-source connection refused, configure a protected Docker daemon socket; on Windows Supabase local logs commonly require Docker Desktop tcp://localhost:2375 (without TLS) or an equivalent secure socket."
      }
      $nativeErrorAction = $ErrorActionPreference
      $ErrorActionPreference = 'SilentlyContinue'
      try {
        $vectorDiagnosticLogs = (& $docker logs --tail 80 $VectorContainer 2>&1 | Out-String)
      } finally {
        $ErrorActionPreference = $nativeErrorAction
      }
      if ($vectorDiagnosticLogs -match '(?i)Listing currently running containers failed|Docker daemon.*Connection refused|tcp connect error.*Connection refused') {
        throw "Vector cannot reach the Docker log source. On Windows, enable Docker Desktop's TCP daemon at tcp://localhost:2375 (without TLS) or provide an equivalent secure Docker socket before enabling local log collection. Current state: $vectorState"
      }
      throw "Vector did not become healthy within ${HealthTimeoutSeconds}s: $vectorState"
    }
    throw "Analytics container did not become healthy within ${HealthTimeoutSeconds}s: $AnalyticsContainer ($analyticsHealth)"
  }

  Start-Sleep -Seconds $PollSeconds
} while ($true)

$vectorParts = $vectorState -split '\|'
if ([int]$vectorParts[2] -gt 0) {
  throw "Vector restarted unexpectedly: $($vectorParts[2]) restart(s)"
}

$nativeErrorAction = $ErrorActionPreference
$ErrorActionPreference = 'SilentlyContinue'
try {
  $recentLogs = (& $docker logs --since "$($WarmupSeconds)s" $VectorContainer 2>&1 | Out-String)
} finally {
  $ErrorActionPreference = $nativeErrorAction
}
if ($recentLogs -match '(?i)connection refused|failed to make HTTP|HTTP error') {
  throw "Vector still reports a recent analytics sink connection error."
}

Write-Output "Vector runtime gate passed: Vector healthy, no restart, Analytics healthy, no recent sink connection errors."
