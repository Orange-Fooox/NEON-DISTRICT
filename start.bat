@echo off
setlocal
cd /d "%~dp0"
title NEON DISTRICT Launcher

echo.
echo ========================================
echo          NEON DISTRICT
echo ========================================
echo.

where py >nul 2>&1
if not errorlevel 1 (
    set "PYTHON=py -3"
    goto START_SERVER
)

where python >nul 2>&1
if not errorlevel 1 (
    set "PYTHON=python"
    goto START_SERVER
)

echo [ERROR] Python 3 was not found.
echo Install Python 3 from https://www.python.org/downloads/
echo During installation, enable "Add Python to PATH".
echo Then run start.bat again.
echo.
pause
exit /b 1

:START_SERVER
echo [INFO] Starting local web server...
start "NEON DISTRICT Server" cmd /k "%PYTHON% -m http.server 8000 --bind 127.0.0.1"

echo [INFO] Waiting for the server to respond...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$deadline=(Get-Date).AddSeconds(20); do { try { $c=New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1',8000); $c.Close(); exit 0 } catch { Start-Sleep -Milliseconds 500 } } while ((Get-Date) -lt $deadline); exit 1"
if errorlevel 1 (
    echo.
    echo [ERROR] The local server did not start on port 8000.
    echo Check the NEON DISTRICT Server window for the actual error.
    echo If port 8000 is already in use, close the other application and retry.
    echo.
    pause
    exit /b 1
)

echo [OK] Server is ready. Opening the game...
start "" "http://127.0.0.1:8000/"
exit /b 0
