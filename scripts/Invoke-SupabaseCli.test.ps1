$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$helperPath = Join-Path $projectRoot "scripts\Invoke-SupabaseCli.ps1"

function Assert-Condition {
    param([bool]$Condition, [string]$Message)

    if (-not $Condition) {
        throw "SUPABASE CLI FALLBACK TEST FAILED: $Message"
    }
}

Assert-Condition (Test-Path -LiteralPath $helperPath) "shared Supabase CLI helper must exist"
$helperText = Get-Content -LiteralPath $helperPath -Raw

Assert-Condition ($helperText -match "function Invoke-SupabaseCli") "helper must expose Invoke-SupabaseCli"
Assert-Condition ($helperText -match "function Test-SupabaseProjectLinked") "helper must verify the linked project before --linked commands"
Assert-Condition ($helperText -match "--project-ref") "helper must link the current worktree to the confirmed project ref"
Assert-Condition ($helperText -match "--dns-resolver") "helper must force the HTTPS DNS resolver for the IPv4-only network"
Assert-Condition ($helperText -notmatch "link[\s\S]{0,160}--skip-pooler") "automatic link must keep Supavisor pooler enabled for IPv4-only networks"
Assert-Condition ($helperText -match "wsl\.exe") "helper must support the WSL fallback"
Assert-Condition ($helperText -match "WSLENV") "fallback must pass the token through WSLENV, not command-line arguments"
Assert-Condition ($helperText -match "SUPABASE_ACCESS_TOKEN/u") "fallback must import only the access token into WSL"
Assert-Condition ($helperText -match "spawn UNKNOWN|Application Control|failed to start process") "fallback must be limited to Windows executable-block diagnostics"
Assert-Condition ($helperText -match "2\.115\.0") "fallback must use the verified pinned CLI version"
Assert-Condition ($helperText -notmatch "SUPABASE_ACCESS_TOKEN.*Arguments") "access token must not be placed in child-process arguments"

Write-Output "SUPABASE CLI FALLBACK TESTS PASSED"
