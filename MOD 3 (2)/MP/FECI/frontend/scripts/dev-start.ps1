# FECI Frontend - Safe Dev Server Startup Script
# Ensures port 3000 is free before starting Vite, without killing unrelated processes.

$TargetPort = 3000
$FrontendDir = Split-Path -Parent $PSScriptRoot  # resolves to the frontend directory

Write-Host ""
Write-Host "=== FECI Frontend Startup ===" -ForegroundColor Cyan
Write-Host ""

# Step 1: Check if port 3000 is in use
$portEntry = netstat -ano | Select-String ":$TargetPort\s+.*LISTENING" | Select-Object -First 1

if ($portEntry) {
    # Extract the PID from the netstat line
    $parts = $portEntry.Line.Trim() -split '\s+'
    $occupyingPid = [int]$parts[-1]

    Write-Host "[INFO] Port $TargetPort is occupied by PID $occupyingPid" -ForegroundColor Yellow

    # Step 2: Identify the process
    try {
        $proc = Get-Process -Id $occupyingPid -ErrorAction Stop
        $procName = $proc.ProcessName
        $procPath = $proc.Path
    } catch {
        Write-Host "[WARN] Cannot inspect PID $occupyingPid (process may have exited)." -ForegroundColor Yellow
        Write-Host "[INFO] Retrying startup..." -ForegroundColor Yellow
        Start-Sleep -Milliseconds 1000
        # Re-check — if port is now free, continue
        $recheck = netstat -ano | Select-String ":$TargetPort\s+.*LISTENING"
        if ($recheck) {
            Write-Host "[ERROR] Port $TargetPort is still occupied. Please investigate manually." -ForegroundColor Red
            exit 1
        }
        $procName = $null
    }

    if ($procName) {
        # Step 3: Determine if this is a Node.js process (likely a stale Vite server)
        $isNode = $procName -match "^node"

        if ($isNode) {
            # Extra safety: check if the process command line references this project
            try {
                $wmiProc = Get-CimInstance Win32_Process -Filter "ProcessId = $occupyingPid" -ErrorAction Stop
                $cmdLine = $wmiProc.CommandLine
            } catch {
                $cmdLine = ""
            }

            $isFECI = ($cmdLine -match "FECI") -or ($cmdLine -match "feci") -or
                      ($cmdLine -match "vite") -or ($cmdLine -match "frontend")

            if ($isFECI) {
                Write-Host "[INFO] Found stale FECI Vite process (PID $occupyingPid)." -ForegroundColor Yellow
                Write-Host "       Command: $cmdLine" -ForegroundColor Gray
                Write-Host "[ACTION] Terminating stale process..." -ForegroundColor Yellow
                try {
                    Stop-Process -Id $occupyingPid -Force -ErrorAction Stop
                    # Wait briefly for the port to be released
                    Start-Sleep -Milliseconds 1500
                    Write-Host "[OK] Stale process terminated." -ForegroundColor Green
                } catch {
                    Write-Host "[ERROR] Failed to terminate PID $occupyingPid. Try running as Administrator." -ForegroundColor Red
                    exit 1
                }
            } else {
                # It's a Node.js process but NOT from this project
                Write-Host "[ERROR] Port $TargetPort is used by another Node.js application (PID $occupyingPid)." -ForegroundColor Red
                Write-Host "        Command: $cmdLine" -ForegroundColor Gray
                Write-Host "        Please stop that process manually before starting the FECI frontend." -ForegroundColor Red
                exit 1
            }
        } else {
            # Not a Node.js process at all - do NOT kill it
            Write-Host "[ERROR] Port $TargetPort is used by '$procName' (PID $occupyingPid), which is not a Node.js process." -ForegroundColor Red
            if ($procPath) {
                Write-Host "        Path: $procPath" -ForegroundColor Gray
            }
            Write-Host "        Please free port $TargetPort manually before starting the FECI frontend." -ForegroundColor Red
            exit 1
        }
    }

    # Verify port is now free
    $recheck = netstat -ano | Select-String ":$TargetPort\s+.*LISTENING"
    if ($recheck) {
        Write-Host "[ERROR] Port $TargetPort is still occupied after cleanup. Please investigate manually." -ForegroundColor Red
        exit 1
    }
}

Write-Host "[OK] Port $TargetPort is available." -ForegroundColor Green
Write-Host "[INFO] Starting Vite dev server at http://localhost:$TargetPort/ ..." -ForegroundColor Cyan
Write-Host ""

# Step 4: Start Vite in the foreground (Ctrl+C will stop it properly)
Set-Location $FrontendDir
npx vite
