@echo off
title Stop AquaSort 3D Server
cd /d "%~dp0"

echo ============================================================
echo   Stopping AquaSort 3D Server (Port 5200)
echo ============================================================

setlocal enabledelayedexpansion
set FOUND=0

for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5200 ^| findstr LISTENING') do (
    set PID=%%a
    if not "!PID!"=="" (
        set FOUND=1
        echo Found process listening on port 5200 with PID: !PID!
        taskkill /f /pid !PID! >nul 2>&1
        echo Successfully stopped process !PID!.
    )
)

if "%FOUND%"=="0" (
    echo No server was found running on port 5200.
) else (
    echo AquaSort 3D server stopped successfully.
)

echo.
timeout /t 3 >nul
