[CmdletBinding()]
param(
  [string]$Container = 'supabase_db_insurance-crm-local'
)

$ErrorActionPreference = 'Stop'

$dockerCommand = Get-Command docker -ErrorAction SilentlyContinue
if ($dockerCommand) {
  $docker = $dockerCommand.Source
} else {
  $docker = 'C:\Program Files\Docker\Docker\resources\bin\docker.exe'
}

if (-not (Test-Path -LiteralPath $docker)) {
  throw "Docker CLI not found: $docker"
}

$health = (& $docker inspect --format '{{.State.Health.Status}}' $Container 2>$null).Trim()
if ($LASTEXITCODE -ne 0 -or $health -ne 'healthy') {
  throw "Local Supabase database container is not healthy: $Container ($health)"
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$testRoot = Join-Path $repoRoot 'supabase\tests'
$testFiles = @(
  (Join-Path $testRoot '0003_security_hardening_test.sql'),
  (Join-Path $testRoot '0004_organization_source_completeness_test.sql')
)

foreach ($testFile in $testFiles) {
  if (-not (Test-Path -LiteralPath $testFile)) {
    throw "Test file not found: $testFile"
  }

  $remotePath = "/tmp/$([IO.Path]::GetFileName($testFile))"
  & $docker cp $testFile "${Container}:$remotePath"
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to copy test file into local Supabase: $testFile"
  }

  & $docker exec $Container psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f $remotePath
  if ($LASTEXITCODE -ne 0) {
    throw "Supabase security matrix failed: $testFile"
  }
}

Write-Output 'Local Supabase security matrix passed: base hardening + organization/source completeness.'
