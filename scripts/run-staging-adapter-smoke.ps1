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
            if ($status -eq 422 -and $Uri -match "/auth/v1/signup$") {
                throw [InvalidOperationException]::new(
                    "Supabase anonymous signup returned HTTP 422. Enable Authentication > Settings > Anonymous Sign-Ins in the staging project (the script does not change that setting)."
                )
            }
            if ([string]::IsNullOrWhiteSpace($reason)) { $reason = "no safe response reason returned" }
            $reason = $reason -replace "(?i)crm-staging-smoke-[^\s]+@example\.com", "[synthetic-email]"
            $reason = $reason -replace "(?i)eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", "[jwt-redacted]"
            if ($reason.Length -gt 240) { $reason = $reason.Substring(0, 240) + "..." }
            throw [InvalidOperationException]::new("Supabase HTTP request failed ($status): $reason")
        }
        throw [InvalidOperationException]::new("Supabase HTTP request failed.")
    }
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
        [string]$ClientId
    )

    $oldAuthJwt = [Environment]::GetEnvironmentVariable("SUPABASE_AUTH_JWT", "Process")
    $oldWorkspaceId = [Environment]::GetEnvironmentVariable("SUPABASE_WORKSPACE_ID", "Process")
    $oldSmokeClientId = [Environment]::GetEnvironmentVariable("STAGING_SMOKE_CLIENT_ID", "Process")
    try {
        $env:SUPABASE_AUTH_JWT = $Jwt
        $env:SUPABASE_WORKSPACE_ID = $WorkspaceId
        $env:STAGING_SMOKE_CLIENT_ID = $ClientId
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
    }
}

function Invoke-WebsiteSmoke {
    param(
        [string]$Jwt,
        [string]$WorkspaceId
    )

    $port = 3210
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

        Write-Output (ConvertTo-Json -Compress -InputObject ([ordered]@{
            status = "PASSED"
            websiteRoot = "passed"
            systemHealth = "passed"
            publicAuthMe = "passed"
            unauthenticatedClientsBlocked = "passed"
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
            "Create an anonymous Supabase Auth test user",
            "Create an owner synthetic workspace",
            "Create one staging smoke client",
            "Read client and client 360 through the formal Supabase adapter",
            "Start the local website and verify root, health, auth.me, and unauthenticated clients.list blocking"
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
    $runId = [Guid]::NewGuid().ToString("N").Substring(0, 12)
    # The new sb_publishable key belongs in apikey only. It is not a JWT and
    # must not be sent as Authorization: Bearer during anonymous signup.
    $authHeaders = @{
        apikey = $anonKey
    }

    Write-Output "Creating anonymous synthetic staging auth identity..."
    $anonymous = Invoke-SupabaseHttp -Method "POST" `
        -Uri "$supabaseUrl/auth/v1/signup" `
        -Headers $authHeaders `
        -Body @{ data = @{ source = "crm_staging_smoke" } }

    $userId = [string]$anonymous.user.id
    if ([string]::IsNullOrWhiteSpace($userId)) { $userId = [string]$anonymous.id }
    if ($userId -notmatch "^[0-9a-fA-F-]{36}$") {
        Stop-StagingSmoke "Supabase Auth did not return an anonymous user id."
    }

    $jwt = [string]$anonymous.access_token
    if ([string]::IsNullOrWhiteSpace($jwt)) {
        Stop-StagingSmoke "Supabase Auth did not return a JWT for the anonymous identity."
    }

    $userHeaders = @{
        apikey = $anonKey
        Authorization = "Bearer $jwt"
    }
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

    $clientCode = "STG-SMOKE-$runId"
    $clientResponse = Invoke-SupabaseHttp -Method "POST" `
        -Uri "$supabaseUrl/rest/v1/clients" `
        -Headers ($userHeaders + @{ "Content-Type" = "application/json"; Prefer = "return=representation" }) `
        -Body @{
            workspace_id = $workspaceId
            client_code = $clientCode
            status = "active"
            full_name = "Synthetic Staging Client"
            source_system = "staging_smoke"
            source_key = $runId
            notes = "Synthetic staging smoke row; no real customer data."
        }

    $clientRow = if ($clientResponse -is [array]) { $clientResponse[0] } else { $clientResponse }
    $clientId = [string]$clientRow.id
    if ($clientId -notmatch "^[0-9a-fA-F-]{36}$") {
        Stop-StagingSmoke "staging synthetic client insert did not return a UUID."
    }

    Write-Output "Running formal Supabase adapter smoke..."
    Invoke-AdapterSmoke -Jwt $jwt -WorkspaceId $workspaceId -ClientId $clientId
    Write-Output "Running website route smoke..."
    Invoke-WebsiteSmoke -Jwt $jwt -WorkspaceId $workspaceId

    $timestamp = (Get-Date).ToUniversalTime().ToString("o")
    $lines = @(
        "# Staging Adapter and Website Smoke Evidence",
        "",
        "- Status: PASSED",
        "- Environment: staging",
        "- Project reference: $script:ProjectRef",
        "- Generated at (UTC): $timestamp",
        "- Data mode: anonymous synthetic Auth user, workspace, and client only",
        "- No email address, password, or other PII is used",
        "- Notion: read-only; no Notion operation is invoked",
        "- Real customer data: not used",
        "",
        "## Checks",
        "",
        "- Anonymous Supabase Auth JWT obtained without exposing it in output",
        "- Formal Supabase adapter listClients/getClient/getClient360: PASS",
        "- Website root HTTP 200: PASS",
        "- Public system.health and auth.me routes: PASS",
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
