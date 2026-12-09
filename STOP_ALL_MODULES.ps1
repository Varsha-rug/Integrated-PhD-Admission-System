Write-Host "===============================================================================" -ForegroundColor Red
Write-Host "         STOPPING ALL PTU Ph.D. UNIFIED SERVICES (ALL 4 MODULES)" -ForegroundColor Red
Write-Host "===============================================================================" -ForegroundColor Red

$ports = @(8000, 5000, 5173, 5001, 3000, 5002)

foreach ($port in $ports) {
    Write-Host "Checking port $port..." -ForegroundColor Yellow
    $connections = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
    if ($connections) {
        $pids = $connections | Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($p in $pids) {
            try {
                Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
                Write-Host "  -> Terminated process PID $p on port $port" -ForegroundColor Green
            } catch {
                Write-Host "  -> Could not terminate process ${p} - $_" -ForegroundColor DarkGray
            }
        }
    } else {
        Write-Host "  -> Port $port is already free." -ForegroundColor DarkGray
    }
}

Write-Host "All specified unified application services for all 4 modules have been stopped." -ForegroundColor Green
