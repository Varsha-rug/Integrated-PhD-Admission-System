Write-Host "===============================================================================" -ForegroundColor Cyan
Write-Host "      PUDUCHERRY TECHNOLOGICAL UNIVERSITY (PTU) - Ph.D. UNIFIED APPLICATION" -ForegroundColor Cyan
Write-Host "  MODULE 1 (Admission) + MODULE 2 (POE-RP) + MODULE 3 (Interview) + MODULE 4 (QE)" -ForegroundColor Cyan
Write-Host "===============================================================================" -ForegroundColor Cyan
Write-Host ""

$base = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $base) { $base = "D:\Varsha\Integrated_project" }

Write-Host "[1/6] Starting Module 1: Admission & Registration (Port 8000)..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$base\phd admission (4)\phd admission`" && python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload"

Write-Host "[2/6] Starting Module 2 Backend: POE-RP Express API (Port 5000)..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$base\MP\server`" && node src/server.js"

Write-Host "[3/6] Starting Module 2 Frontend: POE-RP Vite App (Port 5173)..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$base\MP\phd-exam-portal`" && npm run dev"

Write-Host "[4/6] Starting Module 3 Backend: Interview FastAPI (Port 5001)..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$base\MOD 3 (2)\MP\FECI\backend_python`" && python -m uvicorn main:app --host 127.0.0.1 --port 5001 --reload"

Write-Host "[5/6] Starting Module 3 Frontend: Interview Vite App (Port 3000)..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$base\MOD 3 (2)\MP\FECI\frontend`" && npm run dev"

Write-Host "[6/6] Starting Module 4: Scholar Management & Qualifying Exam (Port 5002)..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$base\PTU PHD QUALIFICATION New\PTU PHD QUALIFICATION PROCESS\backend`" && node server.js"

Write-Host ""
Write-Host "===============================================================================" -ForegroundColor Green
Write-Host "ALL 4 MODULES ARE LAUNCHED IN SEPARATE TERMINALS:" -ForegroundColor Green
Write-Host "  - Module 1 (Common Staff Entry):        http://127.0.0.1:8000/#admin" -ForegroundColor White
Write-Host "  - Module 2 Backend API:                 http://127.0.0.1:5000" -ForegroundColor White
Write-Host "  - Module 2 Examination Portal:          http://localhost:5173" -ForegroundColor White
Write-Host "  - Module 3 Backend API:                 http://127.0.0.1:5001" -ForegroundColor White
Write-Host "  - Module 3 Interview Portal:            http://localhost:3000" -ForegroundColor White
Write-Host "  - Module 4 Qualifying Exam & Scholars:  http://localhost:5002" -ForegroundColor White
Write-Host "===============================================================================" -ForegroundColor Green
