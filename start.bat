@echo off
cd /d "%~dp0"
echo Starting NEON DISTRICT...
start "NEON DISTRICT local server" cmd /k "py -m http.server 8000"
timeout /t 2 /nobreak >nul
start "" "http://localhost:8000"
