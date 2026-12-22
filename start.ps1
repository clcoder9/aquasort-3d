# PowerShell Startup Script for AquaSort 3D
$Host.UI.RawUI.WindowTitle = "AquaSort 3D Dev Server"
Set-Location -Path $PSScriptRoot

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  AquaSort 3D - Photorealistic Bottle Puzzle Server" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Local URL:   http://localhost:5200" -ForegroundColor Yellow
Write-Host "  Press Ctrl+C to stop or run .\stop.ps1" -ForegroundColor Gray
Write-Host "============================================================`n" -ForegroundColor Cyan

npm run dev
