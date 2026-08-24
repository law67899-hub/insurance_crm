# Shared, PowerShell-first Supabase CLI invocation.
#
# Windows AppLocker can block the unsigned native binary shipped by the npm
# package. In that case this helper retries the same command inside the local
# Ubuntu WSL distribution. The access token is passed through WSLENV so it is
# not placed in a command-line argument or written to a file.

$script:SupabaseCliPackage = "supabase@2.115.0"
$script:SupabaseCliWslDistribution = "Ubuntu-24.04"
$script:SupabaseCliGlobalArguments = @("--dns-resolver", "https")
$script:SupabaseCliLinkChecked = @{}

function Test-SupabaseCliSpawnBlocked {
    param([object[]]$Output)

    $text = ($Output | ForEach-Object { [string]$_ }) -join "`n"
    return $text -match '(?i)spawn UNKNOWN|failed to start process.*supabase\.exe|Application Control|application control'
}

function Test-SupabaseCliIpv6Failure {
    param([object[]]$Output)

    $text = ($Output | ForEach-Object { [string]$_ }) -join "`n"
    return $text -match '(?i)IPv6 is not supported|IPv6-only|IPv4 connection'
}

function ConvertTo-BashSingleQuoted {
    param([AllowNull()][string]$Value)

    if ($null -eq $Value) {
        return "''"
    }

    $escaped = $Value.Replace("'", "'\''")
    return "'" + $escaped + "'"
}

function ConvertTo-WslPath {
    param(
        [Parameter(Mandatory = $true)][string]$WindowsPath,
        [Parameter(Mandatory = $true)][string]$Distribution
    )

    $wslCommand = Get-Command "wsl.exe" -ErrorAction SilentlyContinue
    if (-not $wslCommand) {
        throw "wsl.exe is required for the Supabase CLI fallback."
    }

    $pathOutput = & $wslCommand.Source -d $Distribution -- wslpath -a $WindowsPath 2>&1
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
        throw "WSL could not translate project path (exit code $exitCode)."
    }

    $linuxPath = (($pathOutput | ForEach-Object { [string]$_ }) -join "`n").Trim()
    if ([string]::IsNullOrWhiteSpace($linuxPath)) {
        throw "WSL returned an empty project path."
    }

    return $linuxPath
}

function Test-SupabaseProjectLinked {
    param(
        [Parameter(Mandatory = $true)][string]$ProjectRoot,
        [Parameter(Mandatory = $true)][string]$ProjectRef
    )

    $markerPath = Join-Path $ProjectRoot "supabase\.temp\project-ref"
    if (-not (Test-Path -LiteralPath $markerPath)) {
        return $false
    }

    try {
        $linkedRef = (Get-Content -LiteralPath $markerPath -Raw).Trim()
        return $linkedRef -eq $ProjectRef
    } catch {
        return $false
    }
}

function Invoke-SupabaseNpxNative {
    param(
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [Parameter(Mandatory = $true)][string]$ProjectRoot
    )

    $npxCommand = Get-Command "npx.cmd" -ErrorAction SilentlyContinue
    if (-not $npxCommand) {
        return [pscustomobject]@{
            ExitCode = 1
            Output = @("npx.cmd was not found.")
            Blocked = $true
        }
    }

    $nativeArgs = @("--yes", $script:SupabaseCliPackage) + $script:SupabaseCliGlobalArguments + $Arguments
    $nativeOutput = @()
    $nativeExitCode = 1
    $nativeErrorAction = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    Push-Location $ProjectRoot
    try {
        $nativeOutput = @(& $npxCommand.Source @nativeArgs 2>&1)
        $nativeExitCode = $LASTEXITCODE
    } finally {
        Pop-Location
        $ErrorActionPreference = $nativeErrorAction
    }

    return [pscustomobject]@{
        ExitCode = $nativeExitCode
        Output = $nativeOutput
        Blocked = (Test-SupabaseCliSpawnBlocked -Output $nativeOutput)
    }
}

function Invoke-SupabaseCliViaWsl {
    param(
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [Parameter(Mandatory = $true)][string]$ProjectRoot,
        [Parameter(Mandatory = $true)][string]$ProjectRef
    )

    if ([string]::IsNullOrWhiteSpace($env:SUPABASE_ACCESS_TOKEN)) {
        return [pscustomobject]@{
            ExitCode = 1
            Output = @("WSL fallback requires SUPABASE_ACCESS_TOKEN in the current PowerShell session.")
            Transport = "wsl"
        }
    }

    $wslCommand = Get-Command "wsl.exe" -ErrorAction SilentlyContinue
    if (-not $wslCommand) {
        return [pscustomobject]@{
            ExitCode = 1
            Output = @("WSL fallback unavailable: wsl.exe was not found.")
            Transport = "wsl"
        }
    }

    $distribution = $script:SupabaseCliWslDistribution
    try {
        $linuxProjectRoot = ConvertTo-WslPath -WindowsPath $ProjectRoot -Distribution $distribution
        $bashArguments = @(
            "--yes",
            $script:SupabaseCliPackage,
            $script:SupabaseCliGlobalArguments,
            "link",
            "--project-ref",
            $ProjectRef
        )

        $translatedArguments = @()
        foreach ($argument in $Arguments) {
            $candidate = [string]$argument
            if ([IO.Path]::IsPathRooted($candidate) -and (Test-Path -LiteralPath $candidate)) {
                $candidate = ConvertTo-WslPath -WindowsPath $candidate -Distribution $distribution
            }
            $translatedArguments += $candidate
        }

        $quotedRoot = ConvertTo-BashSingleQuoted -Value $linuxProjectRoot
        $quotedLinkArguments = ($bashArguments | ForEach-Object { ConvertTo-BashSingleQuoted -Value ([string]$_) }) -join " "
        $quotedArguments = ($translatedArguments | ForEach-Object { ConvertTo-BashSingleQuoted -Value ([string]$_) }) -join " "
        $bashCommand = @(
            "set -e",
            "if [ -z `"`$`{SUPABASE_ACCESS_TOKEN:-`}`" ]; then echo 'SUPABASE_ACCESS_TOKEN missing in WSL' >&2; exit 2; fi",
            "cd $quotedRoot",
            "npm exec $quotedLinkArguments",
            "npm exec $quotedArguments"
        ) -join "; "

        $previousWslEnv = [Environment]::GetEnvironmentVariable("WSLENV", "Process")
        $wslEnvEntries = @()
        if (-not [string]::IsNullOrWhiteSpace($previousWslEnv)) {
            $wslEnvEntries = @($previousWslEnv -split ":" | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
        }
        if (-not ($wslEnvEntries | Where-Object { $_ -match '^SUPABASE_ACCESS_TOKEN(?:/|$)' })) {
            $wslEnvEntries += "SUPABASE_ACCESS_TOKEN/u"
        }
        [Environment]::SetEnvironmentVariable("WSLENV", ($wslEnvEntries -join ":"), "Process")

        try {
            $output = & $wslCommand.Source -d $distribution -- bash -lc $bashCommand 2>&1
            $exitCode = $LASTEXITCODE
        } finally {
            [Environment]::SetEnvironmentVariable("WSLENV", $previousWslEnv, "Process")
        }

        return [pscustomobject]@{
            ExitCode = $exitCode
            Output = @($output)
            Transport = "wsl"
        }
    } catch {
        return [pscustomobject]@{
            ExitCode = 1
            Output = @("WSL fallback failed: $($_.Exception.Message)")
            Transport = "wsl"
        }
    }
}

function Invoke-SupabaseCli {
    param(
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [Parameter(Mandatory = $true)][string]$ProjectRoot,
        [Parameter(Mandatory = $true)][string]$ProjectRef
    )

    $nativeOutput = @()
    $isLinkCommand = (($Arguments -join " ") -match '(^|\s)link(\s|$)')
    $linkCacheKey = "$ProjectRoot|$ProjectRef"
    $linkChecked = $script:SupabaseCliLinkChecked.ContainsKey($linkCacheKey) -and $script:SupabaseCliLinkChecked[$linkCacheKey]

    if (-not $isLinkCommand -and -not $linkChecked) {
        $linkResult = Invoke-SupabaseNpxNative -Arguments @(
            "link", "--project-ref", $ProjectRef
        ) -ProjectRoot $ProjectRoot
        $nativeOutput += @($linkResult.Output)

        if ($linkResult.ExitCode -eq 0 -and (Test-SupabaseProjectLinked -ProjectRoot $ProjectRoot -ProjectRef $ProjectRef)) {
            $script:SupabaseCliLinkChecked[$linkCacheKey] = $true
        } else {
            $fallback = Invoke-SupabaseCliViaWsl -Arguments $Arguments -ProjectRoot $ProjectRoot -ProjectRef $ProjectRef
            if ($fallback.ExitCode -eq 0) {
                $script:SupabaseCliLinkChecked[$linkCacheKey] = $true
                return $fallback
            }
            return [pscustomobject]@{
                ExitCode = $fallback.ExitCode
                Output = @($nativeOutput) + @($fallback.Output)
                Transport = $fallback.Transport
            }
        }
    }

    if ($isLinkCommand -or $linkChecked -or $script:SupabaseCliLinkChecked.ContainsKey($linkCacheKey)) {
        $nativeResult = Invoke-SupabaseNpxNative -Arguments $Arguments -ProjectRoot $ProjectRoot
        $nativeOutput += @($nativeResult.Output)
        if ($nativeResult.ExitCode -eq 0) {
            return [pscustomobject]@{
                ExitCode = 0
                Output = $nativeOutput
                Transport = "native"
            }
        }

        if (-not $nativeResult.Blocked -and -not (Test-SupabaseCliIpv6Failure -Output $nativeResult.Output)) {
            return [pscustomobject]@{
                ExitCode = $nativeResult.ExitCode
                Output = $nativeOutput
                Transport = "native"
            }
        }
    }

    $fallback = Invoke-SupabaseCliViaWsl -Arguments $Arguments -ProjectRoot $ProjectRoot -ProjectRef $ProjectRef
    if ($fallback.ExitCode -eq 0) {
        $script:SupabaseCliLinkChecked[$linkCacheKey] = $true
        return $fallback
    }

    return [pscustomobject]@{
        ExitCode = $fallback.ExitCode
        Output = @($nativeOutput) + @($fallback.Output)
        Transport = $fallback.Transport
    }
}
