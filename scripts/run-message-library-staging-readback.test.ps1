$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'run-message-library-staging-readback.ps1'
$ErrorActionPreference = 'Continue'
$withoutConfirm = & powershell -NoProfile -ExecutionPolicy Bypass -File $runner 2>&1
if ($LASTEXITCODE -eq 0) { throw 'runner must reject calls without -Preview or -ConfirmStaging' }
$preview = & powershell -NoProfile -ExecutionPolicy Bypass -File $runner -Preview | ConvertFrom-Json
if ($preview.mutating -ne $false) { throw 'preview must be non-mutating' }
if ($preview.expectedMessageCount -ne 1224) { throw 'preview count mismatch' }
Write-Output 'MESSAGE LIBRARY STAGING READBACK GUARD PASSED'
