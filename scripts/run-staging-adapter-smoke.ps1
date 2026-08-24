[CmdletBinding()]
param(
    [switch]$Preview,
    [switch]$ConfirmStaging
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$preflightPath = Join-Path $projectRoot "scripts\check-staging-supabase.ps1"
$evidencePath = Join-Path $projectRoot "docs\STAGING_ADAPTER_SMOKE_EVIDENCE_20260804.md"

function Stop-StagingSmoke {
    param([string]$Message)

    Write-Error "STAGING ADAPTER SMOKE FAILED: $Message"
    exit 1
}

function Invoke-Preflight {
    $output = & powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File $preflightPath 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) {
        Stop-StagingSmoke "staging preflight failed; no adapter smoke was started."
    }

    try {
        return $output.Trim() | ConvertFrom-Json
    } catch {
        Stop-StagingSmoke "staging preflight returned invalid status output."
    }
}

function Invoke-SupabaseHttp {
    param(
        [ValidateSet("GET", "POST")]
        [string]$Method,
        [string]$Uri,
        [hashtable]$Headers,
        [object]$Body
    )

    $request = @{
        Method = $Method
        Uri = $Uri
        Headers = $Headers
        ErrorAction = "Stop"
    }
    if ($null -ne $Body) {
        $request.ContentType = "application/json"
        $request.Body = $Body | ConvertTo-Json -Depth 10 -Compress
    }

    try {
        return Invoke-RestMethod @request
    } catch {
        $status = $null
        $reason = $null
        try {
            $response = $_.Exception.Response
            $status = [int]$response.StatusCode
            $stream = $response.GetResponseStream()
            if ($null -ne $stream) {
                $reader = New-Object IO.StreamReader($stream)
                try {
                    $rawBody = $reader.ReadToEnd()
                    $parsedBody = $rawBody | ConvertFrom-Json -ErrorAction SilentlyContinue
                    $reason = @(
                        [string]$parsedBody.msg,
                        [string]$parsedBody.message,
                        [string]$parsedBody.error_description,
                        [string]$parsedBody.error
                    ) | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -First 1
                } finally {
                    $reader.Dispose()
                    $stream.Dispose()
                }
            }
        } catch { }
        if ($status) {
            if ([string]::IsNullOrWhiteSpace($reason)) { $reason = "no safe response reason returned" }
            $reason = $reason -replace "(?i)crm-staging-smoke-[^\s]+@example\.com", "[synthetic-email]"
            $reason = $reason -replace "(?i)eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", "[jwt-redacted]"
            if ($reason.Length -gt 240) { $reason = $reason.Substring(0, 240) + "..." }
            throw [InvalidOperationException]::new("Supabase HTTP request failed ($status): $reason")
        }
        throw [InvalidOperationException]::new("Supabase HTTP request failed.")
    }
}

function New-SyntheticClient {
    param(
        [hashtable]$Headers,
        [string]$SupabaseUrl,
        [string]$WorkspaceId,
        [string]$RunId,
        [string]$CodeSuffix,
        [string]$FullName
    )

    $response = Invoke-SupabaseHttp -Method "POST" `
        -Uri "$SupabaseUrl/rest/v1/clients" `
        -Headers ($Headers + @{ "Content-Type" = "application/json"; Prefer = "return=representation" }) `
        -Body @{
            workspace_id = $WorkspaceId
            client_code = "STG-SMOKE-$RunId-$CodeSuffix"
            status = "active"
            full_name = $FullName
            source_system = "staging_smoke"
            source_key = "$RunId-$CodeSuffix"
            notes = "Synthetic staging smoke row; no real customer data."
        }
    $row = if ($response -is [array]) { $response[0] } else { $response }
    $id = [string]$row.id
    if ($id -notmatch "^[0-9a-fA-F-]{36}$") {
        throw [InvalidOperationException]::new("staging synthetic client insert did not return a UUID for $CodeSuffix.")
    }
    return $id
}

function New-SyntheticHousehold {
    param(
        [hashtable]$Headers,
        [string]$SupabaseUrl,
        [string]$WorkspaceId,
        [string]$RunId,
        [string]$HeadClientId,
        [string]$SpouseClientId,
        [string]$ChildClientId
    )

    $householdResponse = Invoke-SupabaseHttp -Method "POST" `
        -Uri "$SupabaseUrl/rest/v1/households" `
        -Headers ($Headers + @{ "Content-Type" = "application/json"; Prefer = "return=representation" }) `
        -Body @{
            workspace_id = $WorkspaceId
            name = "Synthetic Staging Household $RunId"
            head_client_id = $HeadClientId
        }
    $householdRow = if ($householdResponse -is [array]) { $householdResponse[0] } else { $householdResponse }
    $householdId = [string]$householdRow.id
    if ($householdId -notmatch "^[0-9a-fA-F-]{36}$") {
        throw [InvalidOperationException]::new("staging synthetic household insert did not return a UUID.")
    }

    $members = @(
        @{ workspace_id = $WorkspaceId; household_id = $householdId; client_id = $HeadClientId; relation_to_head = "self" },
        @{ workspace_id = $WorkspaceId; household_id = $householdId; client_id = $SpouseClientId; relation_to_head = "spouse" },
        @{ workspace_id = $WorkspaceId; household_id = $householdId; client_id = $ChildClientId; relation_to_head = "child" }
    )
    $memberResponse = Invoke-SupabaseHttp -Method "POST" `
        -Uri "$SupabaseUrl/rest/v1/household_members" `
        -Headers ($Headers + @{ "Content-Type" = "application/json"; Prefer = "return=representation" }) `
        -Body $members
    $memberRows = if ($memberResponse -is [array]) { $memberResponse } else { @($memberResponse) }
    if ($memberRows.Count -ne 3) {
        throw [InvalidOperationException]::new("staging synthetic household member insert did not return three rows.")
    }
    return $householdId
}

function Restore-ProcessEnvironmentValue {
    param([string]$Name, [AllowNull()][string]$Value)

    if ($null -eq $Value) {
        Remove-Item -LiteralPath "Env:$Name" -ErrorAction SilentlyContinue
    } else {
        Set-Item -LiteralPath "Env:$Name" -Value $Value
    }
}

function Invoke-AdapterSmoke {
    param(
        [string]$Jwt,
        [string]$WorkspaceId,
        [string]$ClientId,
        [string]$HouseholdId
    )

    $oldAuthJwt = [Environment]::GetEnvironmentVariable("SUPABASE_AUTH_JWT", "Process")
    $oldWorkspaceId = [Environment]::GetEnvironmentVariable("SUPABASE_WORKSPACE_ID", "Process")
    $oldSmokeClientId = [Environment]::GetEnvironmentVariable("STAGING_SMOKE_CLIENT_ID", "Process")
    $oldSmokeHouseholdId = [Environment]::GetEnvironmentVariable("STAGING_SMOKE_HOUSEHOLD_ID", "Process")
    try {
        $env:SUPABASE_AUTH_JWT = $Jwt
        $env:SUPABASE_WORKSPACE_ID = $WorkspaceId
        $env:STAGING_SMOKE_CLIENT_ID = $ClientId
        $env:STAGING_SMOKE_HOUSEHOLD_ID = $HouseholdId
        # Windows PowerShell promotes native stderr records to terminating
        # errors when ErrorActionPreference=Stop. npm may emit a harmless
        # node-linker warning on stderr, so capture the process exit code
        # explicitly and judge the adapter result by that code.
        $nativeErrorAction = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $output = & npx.cmd --yes tsx scripts/staging-adapter-smoke.ts 2>&1
            $exitCode = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $nativeErrorAction
        }
        if ($exitCode -ne 0) {
            throw [InvalidOperationException]::new("formal Supabase adapter smoke returned a failure.")
        }
        $output | ForEach-Object { Write-Output $_ }
    } finally {
        Restore-ProcessEnvironmentValue -Name "SUPABASE_AUTH_JWT" -Value $oldAuthJwt
        Restore-ProcessEnvironmentValue -Name "SUPABASE_WORKSPACE_ID" -Value $oldWorkspaceId
        Restore-ProcessEnvironmentValue -Name "STAGING_SMOKE_CLIENT_ID" -Value $oldSmokeClientId
        Restore-ProcessEnvironmentValue -Name "STAGING_SMOKE_HOUSEHOLD_ID" -Value $oldSmokeHouseholdId
    }
}

function Get-AvailablePort {
    param(
        [int]$StartPort = 3300,
        [int]$Attempts = 40
    )

    for ($offset = 0; $offset -lt $Attempts; $offset++) {
        $candidate = $StartPort + $offset
        $listener = $null
        try {
            $listener = [System.Net.Sockets.TcpListener]::new(
                [System.Net.IPAddress]::Loopback,
                $candidate
            )
            $listener.Start()
            return $candidate
        } catch {
            continue
        } finally {
            if ($null -ne $listener) {
                $listener.Stop()
            }
        }
    }

    throw [InvalidOperationException]::new(
        "No available local port found starting from $StartPort."
    )
}

function Invoke-WebsiteSmoke {
    param(
        [string]$Jwt,
        [string]$WorkspaceId,
        [string]$HouseholdId
    )

    $port = Get-AvailablePort -StartPort 3300
    $baseUrl = "http://127.0.0.1:$port"
    $logPath = Join-Path $projectRoot "tmp\staging-smoke-server.log"
    $errorPath = Join-Path $projectRoot "tmp\staging-smoke-server.err.log"
    New-Item -ItemType Directory -Path (Split-Path -Parent $logPath) -Force | Out-Null
    Remove-Item -LiteralPath $logPath, $errorPath -Force -ErrorAction SilentlyContinue

    $oldNodeEnv = [Environment]::GetEnvironmentVariable("NODE_ENV", "Process")
    $oldPort = [Environment]::GetEnvironmentVariable("PORT", "Process")
    $oldProvider = [Environment]::GetEnvironmentVariable("CRM_DATA_PROVIDER", "Process")
    $oldCrmDemo = [Environment]::GetEnvironmentVariable("CRM_DEMO_MODE", "Process")
    $oldViteDemo = [Environment]::GetEnvironmentVariable("VITE_CRM_DEMO_MODE", "Process")
    $oldAuthJwt = [Environment]::GetEnvironmentVariable("SUPABASE_AUTH_JWT", "Process")
    $oldWorkspaceId = [Environment]::GetEnvironmentVariable("SUPABASE_WORKSPACE_ID", "Process")
    $serverProcess = $null
    try {
        $env:NODE_ENV = "development"
        $env:PORT = [string]$port
        $env:CRM_DATA_PROVIDER = "supabase"
        $env:CRM_DEMO_MODE = "false"
        $env:VITE_CRM_DEMO_MODE = "false"
        $env:SUPABASE_AUTH_JWT = $Jwt
        $env:SUPABASE_WORKSPACE_ID = $WorkspaceId

        $serverProcess = Start-Process -FilePath "cmd.exe" `
            -ArgumentList @("/c", "npx.cmd --yes tsx server/_core/index.ts") `
            -WorkingDirectory $projectRoot `
            -RedirectStandardOutput $logPath `
            -RedirectStandardError $errorPath `
            -WindowStyle Hidden `
            -PassThru

        $rootResponse = $null
        for ($attempt = 0; $attempt -lt 60; $attempt++) {
            Start-Sleep -Milliseconds 500
            try {
                $rootResponse = Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/" -TimeoutSec 3
                break
            } catch {
                if ($serverProcess.HasExited) { break }
            }
        }

        if ($null -eq $rootResponse -or $rootResponse.StatusCode -ne 200) {
            $tail = @()
            if (Test-Path -LiteralPath $errorPath) { $tail += Get-Content -LiteralPath $errorPath -Tail 8 }
            if (Test-Path -LiteralPath $logPath) { $tail += Get-Content -LiteralPath $logPath -Tail 8 }
            $detail = ($tail -join " ") -replace "(?i)(authorization|token|secret|key)=?[^\s]+", "[redacted]"
            throw [InvalidOperationException]::new("website root did not return HTTP 200. $detail")
        }

        $healthInput = @{ json = @{ timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } } | ConvertTo-Json -Compress
        $healthUrl = "$baseUrl/api/trpc/system.health?input=$([Uri]::EscapeDataString($healthInput))"
        $healthResponse = Invoke-WebRequest -UseBasicParsing -Uri $healthUrl -TimeoutSec 5
        if ($healthResponse.StatusCode -ne 200 -or $healthResponse.Content -notmatch '"ok"\s*:\s*true') {
            throw [InvalidOperationException]::new("website health endpoint did not return the expected success payload.")
        }

        $meResponse = Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/api/trpc/auth.me" -TimeoutSec 5
        if ($meResponse.StatusCode -ne 200) {
            throw [InvalidOperationException]::new("public auth.me route did not return HTTP 200.")
        }

        $unauthenticatedBlocked = $false
        try {
            $clientsResponse = Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/api/trpc/clients.list" -TimeoutSec 5
            $unauthenticatedBlocked = $clientsResponse.StatusCode -in @(401, 403)
        } catch {
            try {
                $status = [int]$_.Exception.Response.StatusCode
                $unauthenticatedBlocked = $status -in @(401, 403)
            } catch { $unauthenticatedBlocked = $false }
        }
        if (-not $unauthenticatedBlocked) {
            throw [InvalidOperationException]::new("unauthenticated clients.list was not blocked with 401/403.")
        }

        $householdsInput = @{ json = @{} } | ConvertTo-Json -Compress
        $householdsUrl = "$baseUrl/api/trpc/households.list?input=$([Uri]::EscapeDataString($householdsInput))"
        $householdsResponse = Invoke-WebRequest `
            -UseBasicParsing `
            -Uri $householdsUrl `
            -Headers @{
                Authorization = "Bearer $Jwt"
                "X-CRM-Workspace-Id" = $WorkspaceId
            } `
            -TimeoutSec 5
        if ($householdsResponse.StatusCode -ne 200 -or
            $householdsResponse.Content -notmatch [regex]::Escape($HouseholdId)) {
            throw [InvalidOperationException]::new("authenticated households.list did not return the synthetic household tree.")
        }

        Write-Output (ConvertTo-Json -Compress -InputObject ([ordered]@{
            status = "PASSED"
            websiteRoot = "passed"
            systemHealth = "passed"
            publicAuthMe = "passed"
            unauthenticatedClientsBlocked = "passed"
            authenticatedHouseholdsList = "passed"
            port = $port
        }))
    } finally {
        if ($null -ne $serverProcess -and -not $serverProcess.HasExited) {
            & taskkill.exe /PID $serverProcess.Id /T /F *> $null
        }
        Restore-ProcessEnvironmentValue -Name "NODE_ENV" -Value $oldNodeEnv
        Restore-ProcessEnvironmentValue -Name "PORT" -Value $oldPort
        Restore-ProcessEnvironmentValue -Name "CRM_DATA_PROVIDER" -Value $oldProvider
        Restore-ProcessEnvironmentValue -Name "CRM_DEMO_MODE" -Value $oldCrmDemo
        Restore-ProcessEnvironmentValue -Name "VITE_CRM_DEMO_MODE" -Value $oldViteDemo
        Restore-ProcessEnvironmentValue -Name "SUPABASE_AUTH_JWT" -Value $oldAuthJwt
        Restore-ProcessEnvironmentValue -Name "SUPABASE_WORKSPACE_ID" -Value $oldWorkspaceId
    }
}

if ($Preview -and $ConfirmStaging) {
    Stop-StagingSmoke "Choose either -Preview or -ConfirmStaging, not both."
}
if (-not $Preview -and -not $ConfirmStaging) {
    Stop-StagingSmoke "No remote action is allowed without -Preview or -ConfirmStaging."
}
if (-not (Test-Path -LiteralPath $preflightPath)) {
    Stop-StagingSmoke "Required staging preflight script is missing."
}

$preflight = Invoke-Preflight
$script:ProjectRef = [string]$preflight.projectRef

if ($Preview) {
    [ordered]@{
        environment = "staging"
        provider = "supabase"
        projectRef = $script:ProjectRef
        mutating = $true
        syntheticOnly = $true
        operations = @(
            "Use a pre-authenticated synthetic Supabase Auth JWT (no anonymous signup)",
            "Create an owner synthetic workspace",
            "Create three staging smoke clients and one synthetic household with self/spouse/child members",
            "Read client, client 360, and household tree through the formal Supabase adapters",
            "Start the local website and verify root, health, auth.me, authenticated households.list, and unauthenticated clients.list blocking"
        )
        notion = "read-only; no Notion operation"
        realCustomerData = $false
        nextAction = "Review staging project identity, then rerun with -ConfirmStaging."
    } | ConvertTo-Json -Compress
    exit 0
}

Push-Location $projectRoot
try {
    $anonKey = $env:SUPABASE_ANON_KEY.Trim()
    $supabaseUrl = $env:SUPABASE_URL.Trim().TrimEnd("/")
    $jwt = $env:SUPABASE_AUTH_JWT.Trim()
    if ([string]::IsNullOrWhiteSpace($jwt)) {
        Stop-StagingSmoke "SUPABASE_AUTH_JWT is required for the authenticated staging smoke; anonymous sign-ins are disabled."
    }
    if (($jwt -split '\.').Count -ne 3) {
        Stop-StagingSmoke "SUPABASE_AUTH_JWT must be a signed JWT; its value is never printed."
    }
    $runId = [Guid]::NewGuid().ToString("N").Substring(0, 12)
    $userHeaders = @{
        apikey = $anonKey
        Authorization = "Bearer $jwt"
    }

    Write-Output "Using pre-authenticated synthetic staging Auth identity..."
    $workspaceResponse = Invoke-SupabaseHttp -Method "POST" `
        -Uri "$supabaseUrl/rest/v1/rpc/create_owned_workspace" `
        -Headers $userHeaders `
        -Body @{ workspace_name = "CRM staging smoke $runId" }

    $workspaceId = $null
    if ($workspaceResponse -is [string]) {
        $workspaceId = [string]$workspaceResponse
    } elseif ($workspaceResponse -is [array]) {
        $workspaceId = [string]$workspaceResponse[0]
    } elseif ($workspaceResponse.create_owned_workspace) {
        $workspaceId = [string]$workspaceResponse.create_owned_workspace
    } else {
        $workspaceId = [string]$workspaceResponse
    }
    if ($workspaceId -notmatch "^[0-9a-fA-F-]{36}$") {
        Stop-StagingSmoke "staging workspace bootstrap did not return a UUID."
    }

    $headClientId = New-SyntheticClient -Headers $userHeaders -SupabaseUrl $supabaseUrl -WorkspaceId $workspaceId -RunId $runId -CodeSuffix "HEAD" -FullName "Synthetic Staging Head"
    $spouseClientId = New-SyntheticClient -Headers $userHeaders -SupabaseUrl $supabaseUrl -WorkspaceId $workspaceId -RunId $runId -CodeSuffix "SPOUSE" -FullName "Synthetic Staging Spouse"
    $childClientId = New-SyntheticClient -Headers $userHeaders -SupabaseUrl $supabaseUrl -WorkspaceId $workspaceId -RunId $runId -CodeSuffix "CHILD" -FullName "Synthetic Staging Child"
    $householdId = New-SyntheticHousehold -Headers $userHeaders -SupabaseUrl $supabaseUrl -WorkspaceId $workspaceId -RunId $runId -HeadClientId $headClientId -SpouseClientId $spouseClientId -ChildClientId $childClientId

    Write-Output "Running formal Supabase adapter smoke..."
    Invoke-AdapterSmoke -Jwt $jwt -WorkspaceId $workspaceId -ClientId $headClientId -HouseholdId $householdId
    Write-Output "Running website route smoke..."
    Invoke-WebsiteSmoke -Jwt $jwt -WorkspaceId $workspaceId -HouseholdId $householdId

    $timestamp = (Get-Date).ToUniversalTime().ToString("o")
    $lines = @(
        "# Staging Adapter and Website Smoke Evidence",
        "",
        "- Status: PASSED",
        "- Environment: staging",
        "- Project reference: $script:ProjectRef",
        "- Generated at (UTC): $timestamp",
        "- Data mode: pre-authenticated staging test JWT, synthetic workspace, clients, and household only",
        "- No anonymous signup, email address, password, or other PII is used",
        "- Notion: read-only; no Notion operation is invoked",
        "- Real customer data: not used",
        "",
        "## Checks",
        "",
        "- Pre-authenticated Supabase Auth JWT used without exposing it in output",
        "- Formal Supabase adapter listClients/getClient/getClient360: PASS",
        "- Formal Supabase household list/get tree: PASS",
        "- Website root HTTP 200: PASS",
        "- Public system.health and auth.me routes: PASS",
        "- Authenticated households.list returned the synthetic household: PASS",
        "- Unauthenticated clients.list rejected with 401/403: PASS",
        "",
        "The synthetic staging rows are retained for repeatable staging verification; they contain no real customer data."
    )
    Set-Content -LiteralPath $evidencePath -Value ($lines -join [Environment]::NewLine) -Encoding UTF8
    Write-Output "STAGING ADAPTER AND WEBSITE SMOKE PASSED: $script:ProjectRef"
} catch {
    if ($_.Exception.Message -match "STAGING ADAPTER SMOKE FAILED") {
        throw
    }
    Stop-StagingSmoke $_.Exception.Message
} finally {
    Pop-Location
}

exit 0
