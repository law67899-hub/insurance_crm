[CmdletBinding()]
param(
    [switch]$Json
)

$ErrorActionPreference = "Stop"

function Stop-StagingPreflight {
    param([string]$Message)

    Write-Error "STAGING PREFLIGHT FAILED: $Message"
    exit 1
}

function Get-RequiredEnvironmentValue {
    param([string]$Name)

    $value = [Environment]::GetEnvironmentVariable($Name, "Process")
    if ([string]::IsNullOrWhiteSpace($value)) {
        Stop-StagingPreflight "Missing required environment variable: $Name"
    }

    return $value.Trim()
}

if ($env:CRM_ENV -ne "staging") {
    Stop-StagingPreflight "CRM_ENV=staging is required; remote actions are fail-closed for every other value."
}

if ($env:CRM_DATA_PROVIDER -ne "supabase") {
    Stop-StagingPreflight "CRM_DATA_PROVIDER must equal supabase for staging verification."
}

$projectRef = Get-RequiredEnvironmentValue -Name "SUPABASE_PROJECT_REF"
$supabaseUrlValue = Get-RequiredEnvironmentValue -Name "SUPABASE_URL"
$anonKey = Get-RequiredEnvironmentValue -Name "SUPABASE_ANON_KEY"
$accessToken = Get-RequiredEnvironmentValue -Name "SUPABASE_ACCESS_TOKEN"
$encryptionKey = Get-RequiredEnvironmentValue -Name "CRM_FIELD_ENCRYPTION_KEY"

try {
    $supabaseUrl = [Uri]$supabaseUrlValue
} catch {
    Stop-StagingPreflight "SUPABASE_URL is not a valid absolute URL."
}

if (-not $supabaseUrl.IsAbsoluteUri -or $supabaseUrl.Scheme -ne "https") {
    Stop-StagingPreflight "SUPABASE_URL must be an absolute HTTPS URL for remote staging."
}

$blockedHosts = @("localhost", "127.0.0.1", "0.0.0.0", "::1")
if ($blockedHosts -contains $supabaseUrl.Host.ToLowerInvariant()) {
    Stop-StagingPreflight "SUPABASE_URL points to a local host; use an isolated remote staging project."
}

if ($projectRef -notmatch "^[a-z0-9][a-z0-9-]{2,62}[a-z0-9]$") {
    Stop-StagingPreflight "SUPABASE_PROJECT_REF has an invalid format."
}

$encryptionKeyValid = $false
if ($encryptionKey -match "^[0-9a-fA-F]{64}$") {
    $encryptionKeyValid = $true
} else {
    try {
        $decodedKey = [Convert]::FromBase64String($encryptionKey)
        $encryptionKeyValid = ($decodedKey.Length -eq 32)
    } catch {
        $encryptionKeyValid = $false
    }
}

if (-not $encryptionKeyValid) {
    Stop-StagingPreflight "CRM_FIELD_ENCRYPTION_KEY must be 32 bytes encoded as 64 hex characters or base64."
}

# Keep these assignments so static analysis can verify that required secrets were read,
# while never writing their values to output.
$null = $anonKey.Length
$null = $accessToken.Length

$result = [ordered]@{
    environment = "staging"
    provider = "supabase"
    projectRef = $projectRef
    urlHost = $supabaseUrl.Host
    secretPresence = [ordered]@{
        supabaseAnonKey = $true
        supabaseAccessToken = $true
        crmFieldEncryptionKey = $true
    }
    encryptionKeyFormat = if ($encryptionKey -match "^[0-9a-fA-F]{64}$") { "hex-32-byte" } else { "base64-32-byte" }
    nextAction = "Run the guarded staging migration command with -ConfirmStaging after reviewing this output."
}

$result | ConvertTo-Json -Compress
exit 0
