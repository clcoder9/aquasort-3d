@echo off
title AquaSort 3D Dev Server
cd /d "%~dp0"

echo ============================================================
echo   AquaSort 3D - Photorealistic Bottle Puzzle Server
echo ============================================================
echo   Starting server on: http://localhost:5200
echo.
echo   Press Ctrl+C to terminate, or run stop-server.bat
echo ============================================================
echo.

npm run dev
