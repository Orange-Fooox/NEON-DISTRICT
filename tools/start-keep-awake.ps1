$ErrorActionPreference = 'Stop'
$scriptPath = Join-Path $PSScriptRoot 'keep-awake.ps1'
$arguments = '-NoLogo -NoProfile -ExecutionPolicy Bypass -File "' + $scriptPath + '" -Background'
Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList $arguments
Start-Sleep -Milliseconds 800
& $scriptPath -Status
