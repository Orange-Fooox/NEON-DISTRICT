@echo off
setlocal
cd /d "%~dp0"
title NEON DISTRICT Launcher

echo.
echo ========================================
echo          NEON DISTRICT
echo ========================================
echo.

if not exist "index.html" (
    echo [ERROR] This is not the NEON DISTRICT game folder.
    echo The file index.html was not found here:
    echo %CD%
    echo.
    echo Extract the complete NEON-DISTRICT project and run
    echo start.bat from the folder that contains index.html.
    echo Do not run a copied batch file from Downloads.
    echo.
    pause
    exit /b 1
)

if not exist "src\main.js" (
    echo [ERROR] src\main.js is missing. The game folder is incomplete.
    echo Re-download and extract the complete project archive.
    echo.
    pause
    exit /b 1
)

if not exist "style.css" (
    echo [ERROR] style.css is missing. The game folder is incomplete.
    echo Re-download and extract the complete project archive.
    echo.
    pause
    exit /b 1
)

where py >nul 2>&1
if not errorlevel 1 (
    set "PYTHON=py -3"
    goto GET_PORT
)

where python >nul 2>&1
if not errorlevel 1 (
    set "PYTHON=python"
    goto GET_PORT
)

echo [ERROR] Python 3 was not found.
echo Install Python 3 from https://www.python.org/downloads/
echo During installation, enable "Add Python to PATH".
echo.
pause
exit /b 1

:GET_PORT
echo [INFO] Installing scanned PBR textures, imported CC0 city models and racing music (first launch)...
if exist "tools\install-assets.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\install-assets.ps1"
    if errorlevel 1 (
        echo.
        echo [ERROR] Required imported city architecture could not be installed.
        echo The game will not replace missing GLTF buildings with procedural graphics.
        echo Check the errors above, fix the connection and run start.bat again.
        echo.
        pause
        exit /b 1
    )
) else (
    echo [WARN] Asset installer is missing. The game will use fallback surfaces and no music.
)
echo.
echo [INFO] Selecting an available local port...
for /f %%P in ('powershell -NoProfile -Command "$l=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0);$l.Start();$p=$l.LocalEndpoint.Port;$l.Stop();$p"') do set "PORT=%%P"

if not defined PORT (
    echo [ERROR] Could not select an available local port.
    pause
    exit /b 1
)

echo [INFO] Starting local server on port %PORT%...
start "NEON DISTRICT Server" cmd /k "%PYTHON% -m http.server %PORT% --bind 127.0.0.1"

echo [INFO] Waiting for the server to respond...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$deadline=(Get-Date).AddSeconds(20); do { try { $c=New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1',%PORT%); $c.Close(); exit 0 } catch { Start-Sleep -Milliseconds 500 } } while ((Get-Date) -lt $deadline); exit 1"
if errorlevel 1 (
    echo.
    echo [ERROR] The local server did not start on port %PORT%.
    echo Check the NEON DISTRICT Server window for the actual error.
    echo.
    pause
    exit /b 1
)

echo [OK] Server is ready. Opening the game...
start "" "http://127.0.0.1:%PORT%/"
exit /b 0
