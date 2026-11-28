[CmdletBinding()]
param(
    [switch]$Background,
    [switch]$Stop,
    [switch]$Status
)

$ErrorActionPreference = 'Stop'
$stateRoot = Join-Path $env:LOCALAPPDATA 'NEON-DISTRICT\KeepAwake'
$pidFile = Join-Path $stateRoot 'keep-awake.pid'
$stopFile = Join-Path $stateRoot 'stop.request'
$logFile = Join-Path $stateRoot 'keep-awake.log'
New-Item -ItemType Directory -Force -Path $stateRoot | Out-Null

function Write-KeepAwakeLog([string]$Message) {
    Add-Content -LiteralPath $logFile -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message) -Encoding UTF8
}

if ($Status) {
    $isActive = $false
    $savedPid = 0
    if (Test-Path -LiteralPath $pidFile) {
        [void][int]::TryParse((Get-Content -LiteralPath $pidFile -Raw).Trim(), [ref]$savedPid)
        if ($savedPid -gt 0) {
            try {
                $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$savedPid" -ErrorAction Stop
                $isActive = $null -ne $proc -and $proc.CommandLine -match 'keep-awake\.ps1'
            } catch {}
        }
    }
    if ($isActive) {
        Write-Output "ACTIVE: keep-awake PID $savedPid. System sleep is blocked; display sleep is allowed."
    } else {
        Write-Output 'INACTIVE: no Keep Awake process is running.'
    }
    if (Test-Path -LiteralPath $logFile) {
        Write-Output 'Recent log:'
        Get-Content -LiteralPath $logFile -Tail 8
    }
    exit 0
}

if ($Stop) {
    if (Test-Path -LiteralPath $pidFile) {
        Set-Content -LiteralPath $stopFile -Value 'stop' -Encoding ASCII
        Write-KeepAwakeLog 'Stop requested by user.'
        for ($i = 0; $i -lt 30 -and (Test-Path -LiteralPath $pidFile); $i++) {
            Start-Sleep -Seconds 1
        }
        if (Test-Path -LiteralPath $pidFile) {
            Write-Warning 'Stop request was sent, but the background process has not confirmed shutdown.'
            Write-Warning 'Check the keep-awake.log file for the failure reason.'
            exit 1
        }
        Write-Output 'STOPPED: Windows power request released.'
    } else {
        Write-Output 'INACTIVE: Keep Awake was not running.'
    }
    exit 0
}

$mutex = [System.Threading.Mutex]::new($false, 'Local\NEON_DISTRICT_KEEP_AWAKE')
$ownsMutex = $false
$continuousOnly = [uint32]2147483648
$keepSystemAwake = [uint32]2147483649

try {
    $ownsMutex = $mutex.WaitOne(0)
    if (-not $ownsMutex) {
        Write-Output 'Already active: duplicate start ignored.'
        exit 0
    }

    if (-not ('NeonDistrictPower' -as [type])) {
        Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
public static class NeonDistrictPower {
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern uint SetThreadExecutionState(uint esFlags);
}
'@
    }

    Remove-Item -LiteralPath $stopFile -Force -ErrorAction SilentlyContinue
    Set-Content -LiteralPath $pidFile -Value $PID -Encoding ASCII

    $result = [NeonDistrictPower]::SetThreadExecutionState($keepSystemAwake)
    if ($result -eq 0) {
        throw ('SetThreadExecutionState failed. Win32 error: ' + [Runtime.InteropServices.Marshal]::GetLastWin32Error())
    }

    Write-KeepAwakeLog ("Started. PID={0}; Windows system sleep blocked; display sleep allowed." -f $PID)
    Write-Output 'NEON DISTRICT Keep Awake active. System sleep is blocked; display sleep is allowed.'
    $lastHeartbeat = Get-Date

    while (-not (Test-Path -LiteralPath $stopFile)) {
        Start-Sleep -Seconds 20
        if (Test-Path -LiteralPath $stopFile) { break }

        $result = [NeonDistrictPower]::SetThreadExecutionState($keepSystemAwake)
        if ($result -eq 0) {
            throw ('SetThreadExecutionState heartbeat failed. Win32 error: ' + [Runtime.InteropServices.Marshal]::GetLastWin32Error())
        }

        if (((Get-Date) - $lastHeartbeat).TotalMinutes -ge 5) {
            Write-KeepAwakeLog 'Heartbeat OK. Windows system sleep remains blocked.'
            $lastHeartbeat = Get-Date
        }
    }
}
catch {
    if ($ownsMutex) { Write-KeepAwakeLog ("ERROR: " + $_.Exception.Message) }
    throw
}
finally {
    # A duplicate process must never clear the owner process's PID or stop files.
    if ($ownsMutex) {
        try { [void][NeonDistrictPower]::SetThreadExecutionState($continuousOnly) } catch {}
        Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $stopFile -Force -ErrorAction SilentlyContinue
        Write-KeepAwakeLog 'Stopped. Windows power request released.'
        try { $mutex.ReleaseMutex() } catch {}
    }
    $mutex.Dispose()
}
