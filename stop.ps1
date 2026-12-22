# PowerShell Stop Script for AquaSort 3D
Set-Location -Path $PSScriptRoot

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Stopping AquaSort 3D Server (Port 5200)" -ForegroundColor Yellow
Write-Host "============================================================" -ForegroundColor Cyan

$connections = Get-NetTCPConnection -LocalPort 5200 -State Listen -ErrorAction SilentlyContinue

if ($connections) {
    foreach ($conn in $connections) {
        $procId = $conn.OwningProcess
        Write-Host "Stopping process PID $procId on port 5200..." -ForegroundColor Green
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    }
    Write-Host "AquaSort 3D server stopped successfully." -ForegroundColor Green
} else {
    Write-Host "No active server was found listening on port 5200." -ForegroundColor Gray
}
