$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$projectRoot = (Resolve-Path -LiteralPath $projectRoot).Path
$containerProjectRoot = $null
$testFiles = @(
    (Join-Path $projectRoot "supabase\tests\0003_security_hardening_test.sql"),
    (Join-Path $projectRoot "supabase\tests\0004_organization_source_completeness_test.sql"),
    (Join-Path $projectRoot "supabase\tests\0005_client_360_security_test.sql"),
    (Join-Path $projectRoot "supabase\tests\0006_client_360_secure_write_rpc_test.sql"),
    (Join-Path $projectRoot "supabase\tests\0007_advisor_security_hardening_test.sql"),
    (Join-Path $projectRoot "supabase\tests\0008_advisor_private_rpc_boundaries_test.sql"),
    (Join-Path $projectRoot "supabase\tests\0009_client360_operational_test.sql"),
    (Join-Path $projectRoot "supabase\tests\0010_message_library_security_test.sql")
)

$dockerCommand = Get-Command "docker.exe" -ErrorAction SilentlyContinue
$dockerPath = $null
if ($dockerCommand) {
    $dockerPath = $dockerCommand.Source
} else {
    $dockerDesktopPath = "C:\Program Files\Docker\Docker\resources\bin\docker.exe"
    if (Test-Path -LiteralPath $dockerDesktopPath) {
        $dockerPath = $dockerDesktopPath
    }
}

if (-not $dockerPath) {
    throw "Docker Desktop is not installed or docker.exe is not in PATH."
}

$dockerDirectory = Split-Path -Parent $dockerPath
if (-not (($env:PATH -split ';') -contains $dockerDirectory)) {
    $env:PATH = "$dockerDirectory;$env:PATH"
}

$npxCommand = Get-Command "npx.cmd" -ErrorAction SilentlyContinue
if (-not $npxCommand) {
    throw "npx.cmd is required to run the Supabase CLI."
}

$containerCliImage = if ($env:SUPABASE_CLI_CONTAINER_IMAGE) {
    $env:SUPABASE_CLI_CONTAINER_IMAGE
} else {
    "docker:cli"
}
$useContainerCli = $false
$script:SupabaseCliExitCode = 0

function ConvertTo-DockerDesktopProjectPath {
    param([string]$WindowsPath)

    $fullPath = [System.IO.Path]::GetFullPath($WindowsPath)
    if ($fullPath -notmatch '^(?<drive>[A-Za-z]):\\(?<rest>.*)$') {
        throw "The project path must be on a Windows drive that Docker Desktop can map: $fullPath"
    }

    $rest = $Matches.rest -replace '\\', '/'
    return "/mnt/host/$($Matches.drive.ToLowerInvariant())/$rest"
}

$containerProjectRoot = ConvertTo-DockerDesktopProjectPath -WindowsPath $projectRoot

function Write-SanitizedCliOutput {
    param([object[]]$Output)

    foreach ($line in $Output) {
        $text = [string]$line
        if ($text -match '(?i)publishable|secret\s+\||secret key|anon key|service_role|sb_(publishable|secret)|jwt[_ -]?secret|api key') {
            continue
        }

        Write-Output $line
    }
}

function Invoke-ContainerSupabaseCli {
    param([string[]]$SupabaseArguments)

    $cliCommand = "apk add --no-cache nodejs npm >/dev/null && npx --yes supabase@latest $($SupabaseArguments -join ' ')"
    $dockerArguments = @(
        "run", "--rm",
        "-v", "$projectRoot`:$containerProjectRoot",
        "-w", $containerProjectRoot,
        "-v", "/var/run/docker.sock:/var/run/docker.sock",
        "-e", "SUPABASE_SERVICES_HOSTNAME=host.docker.internal",
        $containerCliImage,
        "sh", "-lc", $cliCommand
    )

    $nativeErrorAction = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $cliOutput = & $dockerPath @dockerArguments 2>&1
        $script:SupabaseCliExitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $nativeErrorAction
    }
    Write-SanitizedCliOutput -Output $cliOutput
}

function Invoke-SupabaseCli {
    param([string[]]$SupabaseArguments)

    if (-not $script:useContainerCli) {
        $nativeErrorAction = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $nativeOutput = & $npxCommand.Source --yes supabase@latest @SupabaseArguments 2>&1
            $nativeExitCode = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $nativeErrorAction
        }
        if ($nativeExitCode -eq 0) {
            $script:SupabaseCliExitCode = 0
            Write-SanitizedCliOutput -Output $nativeOutput
            return
        }

        Write-Warning "Native Supabase CLI failed with exit code $nativeExitCode; retrying through the official Docker CLI container."
        $script:useContainerCli = $true
    }

    Invoke-ContainerSupabaseCli -SupabaseArguments $SupabaseArguments
}

Push-Location $projectRoot
try {
    Invoke-SupabaseCli -SupabaseArguments @("start")
    if ($script:SupabaseCliExitCode -ne 0) {
        throw "supabase start failed."
    }

    $resetSucceeded = $false
    foreach ($attempt in 1..2) {
        # The current CLI asks for reset confirmation even in a non-interactive
        # PowerShell process; --yes keeps this synthetic-only runner deterministic.
        Invoke-SupabaseCli -SupabaseArguments @("--yes", "db", "reset")
        if ($script:SupabaseCliExitCode -eq 0) {
            $resetSucceeded = $true
            break
        }

        if ($attempt -lt 2) {
            Write-Warning "supabase db reset failed during container bootstrap; retrying once."
            Start-Sleep -Seconds 10
        }
    }

    if (-not $resetSucceeded) {
        throw "supabase db reset failed after 2 attempts."
    }

    foreach ($testFile in $testFiles) {
        if (-not (Test-Path -LiteralPath $testFile)) {
            throw "Supabase test file not found: $testFile"
        }

        Write-Host "Running Supabase test matrix: $([System.IO.Path]::GetFileName($testFile))"
        Get-Content -Raw -LiteralPath $testFile |
            & $dockerPath exec -i supabase_db_insurance-crm-local `
                psql -U postgres -d postgres -v ON_ERROR_STOP=1

        if ($LASTEXITCODE -ne 0) {
            throw "Supabase test matrix failed: $testFile"
        }
    }

    $vectorGate = Join-Path $projectRoot "scripts\check-vector-runtime.ps1"
    & powershell -ExecutionPolicy Bypass -File $vectorGate
    if ($LASTEXITCODE -ne 0) {
        throw "Vector runtime gate failed."
    }
}
finally {
    Pop-Location
}
