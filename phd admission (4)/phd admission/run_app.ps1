# PTU PhD Admission System Launcher
Write-Host "============================================================" -ForegroundColor Green
Write-Host "Starting PTU PhD Admission System (Backend + Frontend)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Application URL: http://127.0.0.1:8000" -ForegroundColor Yellow
Write-Host "API Docs:        http://127.0.0.1:8000/docs" -ForegroundColor Yellow
Write-Host ""

Set-Location -Path $PSScriptRoot
python -m uvicorn app.main:app --app-dir backend --reload --port 8000
