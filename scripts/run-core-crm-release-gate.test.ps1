$ErrorActionPreference = 'Stop'

$script = Join-Path $PSScriptRoot 'run-core-crm-release-gate.ps1'

function Assert-Condition {
    param(
        [bool]$Condition,
        [string]$Message
    )

    if (-not $Condition) {
        throw "RELEASE GATE TEST FAILED: $Message"
    }
}

$previousVectorStatus = $env:CRM_TEST_VECTOR_STATUS
try {
    $env:CRM_TEST_VECTOR_STATUS = 'unhealthy'
    $failed = $false
    try {
        & $script -Preview | Out-Null
    } catch {
        $failed = $_.Exception.Message -match 'VECTOR_UNHEALTHY'
    }
    Assert-Condition $failed 'an unhealthy Vector must fail closed with VECTOR_UNHEALTHY'

    $env:CRM_TEST_VECTOR_STATUS = 'healthy'
    $previewLines = @(& $script -Preview)
    $preview = ($previewLines -join "`n") | ConvertFrom-Json
    Assert-Condition ($preview.staging.status -eq 'not_run') 'preview must not be recorded as staging evidence'
    Assert-Condition ($preview.deployment -eq 'not_authorized') 'preview must remain deployment-blocked'
    Assert-Condition ($preview.realImport -eq 'not_authorized') 'preview must remain real-import-blocked'

    $runLines = @(& $script -Run)
    $run = ($runLines -join "`n") | ConvertFrom-Json
    Assert-Condition ($run.local.checks.type.status -eq 'passed') 'run mode must tolerate non-fatal npm warning output'

    Write-Output 'RELEASE GATE TEST PASSED'
} finally {
    if ($null -eq $previousVectorStatus) {
        Remove-Item Env:CRM_TEST_VECTOR_STATUS -ErrorAction SilentlyContinue
    } else {
        $env:CRM_TEST_VECTOR_STATUS = $previousVectorStatus
    }
}
