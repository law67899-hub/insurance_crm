param([switch]$Preview, [switch]$ConfirmStaging)
$ErrorActionPreference = 'Stop'
if (-not $Preview -and -not $ConfirmStaging) { throw 'Specify -Preview or -ConfirmStaging' }
if ($ConfirmStaging) { throw 'Staging confirmation requires explicit operator workflow and credentials; no automatic mutation is performed by this runner.' }
$result = npx.cmd tsx (Join-Path $PSScriptRoot 'message-library-staging-readback.ts') --preview | ConvertFrom-Json
if ($result.mutating -ne $false -or $result.expectedMessageCount -ne 1224) { throw 'preview guard failed' }
$result | ConvertTo-Json -Depth 5
